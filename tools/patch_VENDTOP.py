#!/usr/bin/env python3
"""patch VENDTOP (owner 12/23: "On vendors … what companies are shown before the More … by most clicked or most used").
The store links, the supplier profiles and the vendor table: 📌 pinned first, then most used (last 12 months) + taps on this device, ties A-Z.
Puts tools/vendtop_block.js on the page and points the three lists at it. Idempotent. Run from the repository folder."""
import io, sys
P = 'index.html'
t = io.open(P, encoding='utf-8', newline='').read(); n0 = t; n = 0
B = io.open('tools/vendtop_block.js', encoding='utf-8').read()
A0, A1 = '<script id="gc-patch-vendtop">\n', '</script>\n'
if A0 in t:
    i = t.index(A0) + len(A0); j = t.index(A1, i)
    if t[i:j] != B: t = t[:i] + B + t[j:]; n += 1
else:
    at = '<script id="gc-patch-depth2">'
    assert t.count(at) == 1, at
    t = t.replace(at, A0 + B + A1 + at); n += 1
VT = 'window._gcVendTop'
R = [
 # the Vendors page: the order, redrawn when a pin changes
 ('L=kn.filter(B=>!B.isSub),Y=L.filter(B=>B.web),We=H?', 'L=%s?%s.sort(kn.filter(B=>!B.isSub)):kn.filter(B=>!B.isSub)/* patch VENDTOP */,Y=L.filter(B=>B.web),We=H?' % (VT, VT)),
 ('hasCredit:!1},[y,T]=ce.useState(Q),L=window._gcVendTop?', 'hasCredit:!1},[y,T]=ce.useState(Q),_vtT=ce.useState(0),_vtE=ce.useEffect(()=>{const f=()=>_vtT[1](x=>x+1);window.addEventListener("gc-vendtop",f);return()=>window.removeEventListener("gc-vendtop",f)},[]),L=window._gcVendTop?'),
 # the store links
 ('e.jsxs("a",{"data-pgh":_pi>7?"venl":void 0,href:B.web,', 'e.jsxs("a",{"data-pgh":_pi>7?"venl":void 0,"data-vt":B.name,href:B.web,'),
 ('children:["🌐 ",B.name]},B.id)).concat(Y.length>8?', 'children:["🌐 ",B.name,%s&&e.jsx("span",%s.props(B.name))]},B.id)).concat(Y.length>8?' % (VT, VT)),
 # the table's name
 ('e.jsx("td",{style:{padding:"5px 8px",fontWeight:600},children:B.web?e.jsxs("a",{href:B.web,target:"_blank",rel:"noreferrer",style:{color:u.acc2,textDecoration:"none",fontWeight:700},children:[B.name," ↗"]}):B.name})',
  'e.jsxs("td",{style:{padding:"5px 8px",fontWeight:600},children:[B.web?e.jsxs("a",{"data-vt":B.name,href:B.web,target:"_blank",rel:"noreferrer",style:{color:u.acc2,textDecoration:"none",fontWeight:700},children:[B.name," ↗"]}):B.name,%s&&e.jsx("span",%s.props(B.name))]})' % (VT, VT)),
 # 🏪 Supplier profiles
 ("function vendorCard(){\n  var l = supplierList();", "function vendorCard(){\n  var VT = W._gcVendTop; if (VT) VT.orders = ORDERS;\n  var l = VT ? VT.sort(supplierList()) : supplierList();   /* patch VENDTOP: most used first */"),
 ("""l.slice(0, 40).map(function(v){ var P = profOf(v.key); return '<button class="dp2-v" data-v="' + esc(v.key) + '"><b>'""", """l.slice(0, 40).map(function(v){ var P = profOf(v.key); return '<button class="dp2-v" data-vt="' + esc(v.name) + '" data-v="' + esc(v.key) + '">' + (VT ? VT.pinHtml(v.name) : '') + '<b>'"""),
]
for a, b in R:
    if b in t: continue
    assert t.count(a) == 1, (t.count(a), a[:90])
    t = t.replace(a, b); n += 1
if t == n0: print('patch VENDTOP: already patched'); sys.exit(0)
io.open(P, 'w', encoding='utf-8', newline='').write(t)
print('patch VENDTOP: %d change(s)' % n)
