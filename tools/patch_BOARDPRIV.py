#!/usr/bin/env python3
"""patch BOARDPRIV (owner 12/15: "if we share these files its for the company only — never share those files with subs: how we bid,
where we bid from etc", on the 📢 Put on bid portal sheet's "Plans / files to share" listing a BuildingConnected project link).
  index.html (BIDSITE3 sheet)  a link that is not a plan set (Google Drive / Dropbox, or a direct PDF off a bid board) — a bid board's /
                               plan room's / invitation page — is listed "🔒 Company only — never shared with subs", greyed and never
                               ticked or posted (the same rule the server applies: _lib/subvis.js planSetLink)
  netlify/functions/_lib/subvis.js  more bid boards on the never-to-subs host list (PlanHub, iSqFt / ConstructConnect, SmartBid, Procore,
                               Pipeline Suite, BidClerk, Dodge, BidMail, Autodesk Construction Cloud …)
Idempotent."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def edit(rel, pairs):
    p = os.path.join(ROOT, rel); src = open(p, encoding='utf-8').read(); out = src
    for a, b, mark in pairs:
        if mark in out: continue
        assert out.count(a) == 1, 'BOARDPRIV anchor %r in %s: %d' % (a[:60], rel, out.count(a))
        out = out.replace(a, b, 1)
    if out != src: open(p, 'w', encoding='utf-8').write(out); return 1
    return 0
n = 0
n += edit('index.html', [
  ("function filesOf(c){\n  var out = [], seen = {};\n",
   "/* patch BOARDPRIV: a link subs may get — a plan set only (Drive / Dropbox, or a direct PDF that is not on a bid board); the rest is company only */\n"
   "var BP_BOARD = /(^|\\.)(buildingconnected\\.com|planhub\\.com|planhubprojects\\.com|isqft\\.com|constructconnect\\.com|smartbidnet\\.com|smartbid\\.co|procore\\.com|pipelinesuite\\.com|bidclerk\\.com|construction\\.com|dodge\\.construction\\.com|bidmail\\.com|autodesk\\.com|acc\\.autodesk\\.com|sam\\.gov|bidnetdirect\\.com|bonfirehub\\.com|demandstar\\.com|publicpurchase\\.com|planetbids\\.com|ionwave\\.net|bidsync\\.com|periscopeholdings\\.com|blueprintsonline\\.com|e-arc\\.com|planroom\\.[a-z.]+)$/i;\n"
   "var BP_ROOM = /\\b(plan\\s*-?\\s*rooms?|planrooms?|bid\\s*rooms?|bid\\s*boards?|solicitations?|invitations?\\s+to\\s+bid|itb|bidding\\s+documents?|bid\\s+documents?|reply\\s+to)\\b/i;\n"
   "function bpHost(u){ try { return new URL(s(u)).hostname.toLowerCase(); } catch (e) { return ''; } }\n"
   "function bpPriv(link, name){ if (!link) return false; var h = bpHost(link); if (/(^|\\.)(drive\\.google\\.com|docs\\.google\\.com|dropbox\\.com)$/.test(h)) return false;\n"
   "  if (BP_BOARD.test(h) || BP_ROOM.test(s(name))) return true; var path = ''; try { path = new URL(s(link)).pathname; } catch (e) {} return !/\\.pdf$/i.test(path); }\n"
   "function filesOf(c){\n  var out = [], seen = {};\n", 'patch BOARDPRIV: a link subs may get'),
  ("  return out;\n}\n/* patch BIDINVITE2 (owner 12/4:",
   "  out.forEach(function(f){ if (f.link && bpPriv(f.link, f.name)) { f.priv = true; f.pick = false; } });   /* patch BOARDPRIV */\n  return out;\n}\n/* patch BIDINVITE2 (owner 12/4:", "f.priv = true; f.pick = false;"),
  ("UI.files.map(function(f, i){ var was = (f.ref && refs[f.ref]) || (f.link && links[f.link]), on = f.checked != null ? f.checked : (was || (!J && f.pick) || f.fresh);\n",
   "UI.files.map(function(f, i){ if (f.priv) return '<label data-bp-priv=\"1\" style=\"opacity:.6;cursor:default\"><input type=\"checkbox\" disabled> <span>🔒 ' + esc(f.name) + ' <span class=\"mut\">— company only, never shared with subs (a bid board / plan room page)</span></span></label>';   /* patch BOARDPRIV */\n    var was = (f.ref && refs[f.ref]) || (f.link && links[f.link]), on = f.checked != null ? f.checked : (was || (!J && f.pick) || f.fresh);\n", 'data-bp-priv'),
])
n += edit('netlify/functions/_lib/subvis.js', [
  ("const HOST = /(^|\\.)(buildingconnected\\.com|sam\\.gov|",
   "const HOST = /(^|\\.)(buildingconnected\\.com|planhub\\.com|planhubprojects\\.com|isqft\\.com|constructconnect\\.com|smartbidnet\\.com|smartbid\\.co|procore\\.com|pipelinesuite\\.com|bidclerk\\.com|construction\\.com|bidmail\\.com|autodesk\\.com|blueprintsonline\\.com|e-arc\\.com|sam\\.gov|",   # patch BOARDPRIV
   'planhubprojects\\.com|isqft'),
])
print('patched %d file(s)' % n if n else 'already patched')
