#!/usr/bin/env python3
"""patch MKTPHONE (owner 12/28: "Make the marketing managers app on his phone very simple and his most used buttons"; "a button so he can qualify lsa
and … a button that is a quick to a link for any other things he might need Facebook Google AdWords meta etc"): the Marketing Manager's phone app
(tools/mktphone_block.js -> index.html), his Google-lead answers from the page (only texts.js ?lsaleads / ?lsamark), ONE quick links list
(_gcGQL.all(): the marketing accounts + the marketing sign-in pages), and "Website editor" opens the CRM's own website page.
Server: netlify/functions/_lib/mktlinks.js, soc.js mm_links, _lib/lsarate.js, _lib/smsalert.js, texts.js. Idempotent; a changed block replaces the old."""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(R, f), encoding='utf-8', newline='').read()
def wr(f, t): p = os.path.join(R, f); open(p + '.new', 'w', encoding='utf-8', newline='').write(t); os.replace(p + '.new', p)
def ed(t, a, b, what, n=1):
    if b in t: return t
    if t.count(a) != n: sys.exit('MKTPHONE: anchor %s found %d times' % (what, t.count(a)))
    return t.replace(a, b)
done = 0
t = t0 = rd('index.html')
# 1. his page may ask the texts function for the Google leads and for the mark, nothing else of it
t = ed(t, "(n === 'texts' && /[?&](lsanoph|lsaphone)=/.test(u))", "(n === 'texts' && /[?&](lsanoph|lsaphone|lsaleads|lsamark)=/.test(u)) /* patch MKTPHONE: the Google leads list and his answer */", 'fence')
# 2. his answer on a Google lead is no call to the customer
t = ed(t, "if (!d.sent && !d.pmBad && !d.noAnswer && !s(l.contactedAt))", "if (!d.sent && !d.pmBad && !d.noAnswer && !d.noContact && !s(l.contactedAt))", 'textMarks')
# 3. the admin's switch says what it covers now
t = ed(t, "Show him the caller\\'s full number (off: the last 4 digits only)</label>'", "Show him the caller\\'s full number in his texts and e-mails (off: the last 4 digits only)</label>'", 'switch')
# 4. "Website editor": the gear button on the website is gone; the CRM has its own page
OLD, NEW = "d: 'Edit the website: open grayco-cs.com, then the gear button, bottom right'", "act: 'web', d: 'Change the words and photos of our website, here in the CRM'"
if OLD in t: t = t.replace(OLD, NEW)
if t.count(NEW) != 2: sys.exit('MKTPHONE: website editor %d' % t.count(NEW))
LA = """'</div><a class="gmt-btn' + (x.soon ? ' o' : '') + '" href="'"""
LB = """'</div><a class="gmt-btn' + (x.soon ? ' o' : '') + '"' + (x.act === 'web' ? ' data-web-edit' : '') + ' href="'"""
t = ed(t, LA, LB, 'logins page')
t = ed(t, "if (_ml) return W.open(_ml.url, '_blank', 'noopener'); }", "if (_ml && _ml.act === 'web' && W._gcWebEdit && W._gcWebEdit.state().can) return W._gcWebEdit.open(); if (_ml) return W.open(_ml.url, '_blank', 'noopener'); }", 'systems')
# 5. one quick links list
t = ed(t, "function cfgQ(){ try { var c = X() && X().cfg ? X().cfg() : null; var q = c && c.quickLinks; return q && typeof q === 'object' ? q : {}; } catch (e) { return {}; } }",
"""/* patch MKTPHONE: soc.js mm_links gives the list word for word (the Marketing Manager's own copy of the settings hides long numbers): the newer one counts */
var KEPT = null; try { KEPT = JSON.parse(localStorage.getItem('gc_mkt_cache:quicklinks') || 'null'); } catch (e) {}
function keep(q){ if (!q || typeof q !== 'object') return; KEPT = q; try { localStorage.setItem('gc_mkt_cache:quicklinks', JSON.stringify(q)); } catch (e) {} }
function cfgQ(){ try { var c = X() && X().cfg ? X().cfg() : null; var q = c && c.quickLinks; q = q && typeof q === 'object' ? q : {}; return KEPT && s(KEPT.at) >= s(q.at) ? KEPT : q; } catch (e) { return KEPT || {}; } }""", 'cfgQ')
t = ed(t, "    return { k: d.k, g: d.g, ic: d.ic, l: d.l, url: url, d: d.d, id: s(ids[d.k]).slice(0, 60), listing: lu && lu !== url ? lu : '' };",
          "    return { k: d.k, g: d.g, ic: d.ic, l: s(q.names && q.names[d.k]) || d.l, url: url, d: d.d, act: d.act || '', id: s(ids[d.k]).slice(0, 60), listing: lu && lu !== url ? lu : '' };", 'link')
t = ed(t, "if (url && l) out.push({ k: 'x' + i, g: 'x', ic:", "if (url && l) out.push({ k: s(x.k) || 'x' + i, g: s(x.g) || 'x', ic:", 'extra')
t = ed(t, "function cid(){ var v = s(cfgQ().cid);", """/* patch MKTPHONE: the ONE list for the phone's 🔗 Quick links = the accounts above + the 🔗 Marketing logins that are not in it + our website and YouTube.
   ask = nobody gave the CRM the address of that page yet (never a guess); star / hidden / names / order are saved for everyone in marketing */
var LOGCOV = { ga: 1, gsc: 1, gads: 1, lsa: 1, metaads: 1, gbp: 1, meta: 1, metaev: 1, site: 1, review: 1, instagram: 1 };
var FULL = { gads: 'Google Ads (AdWords)', lsa: 'Local Services Ads', lsaleads: 'Google leads page', metabs: 'Meta Business Suite', metaads: 'Meta Ads Manager', metaev: 'Meta Events Manager', fbpage: 'Our Facebook page', ig: 'Our Instagram', review: 'Our review link' };
var ORD = ['gads', 'lsa', 'lsaleads', 'gbp', 'ga', 'gsc', 'gtm', 'youtube', 'metabs', 'metaads', 'metaev', 'fbpage', 'ig', 'website', 'review', 'site', 'linkedin', 'nextdoor'];
function all(){
  var q = cfgQ(), u = q.urls && typeof q.urls === 'object' ? q.urls : {}, nm = q.names || {}, st = q.star || {}, hd = q.hide || {}, od = arr(q.order);
  var L = links().map(function(x){ return { k: x.k, g: x.g, l: s(nm[x.k]) || FULL[x.k] || x.l, url: x.act ? '' : x.url, act: x.act || '', extra: !!x.extra }; });
  L.forEach(function(x){ if (x.k === 'ig') { x.url = okUrl(u.ig) || listingUrl('instagram'); x.ask = !x.url; } });
  L.push({ k: 'youtube', g: 'google', l: s(nm.youtube) || 'YouTube', url: okUrl(u.youtube) || 'https://studio.youtube.com/' }, { k: 'website', g: 'web', l: s(nm.website) || 'Our website', url: okUrl(u.website) || 'https://grayco-cs.com/' });
  arr(W._gcMktLogins).forEach(function(x){ if (!x || LOGCOV[x.k]) return; var own = x.k === 'linkedin', url = okUrl(u[x.k]) || (own ? listingUrl('linkedin') : okUrl(x.url)); L.push({ k: x.k, g: /^g/.test(x.k) ? 'google' : 'list', l: s(nm[x.k]) || x.l, url: url, ask: own && !url, soon: !own && x.soon }); });
  var pos = function(k){ var i = od.indexOf(k); if (i >= 0) return i; i = ORD.indexOf(k); return od.length + (i >= 0 ? i : ORD.length); };
  return L.map(function(x, i){ x.i = i; x.star = !!st[x.k]; x.hidden = !!hd[x.k]; return x; }).filter(function(x){ return x.url || x.ask || x.act; }).sort(function(a, b){ return pos(a.k) - pos(b.k) || a.i - b.i; });
}
function cid(){ var v = s(cfgQ().cid);""", 'all')
t = ed(t, """'" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer" title="' + esc(x.d || x.l) + '">'""", """'"' + (x.act === 'web' ? ' data-web-edit' : '') + ' href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer" title="' + esc(x.d || x.l) + '">'""", 'strip')
t = ed(t, "if (m && s(m[1]) && okUrl(m[2])) extra.push({ l: s(m[1]).slice(0, 40), url: m[2] });", "if (m && s(m[1]) && okUrl(m[2])) { var was = arr(cfgQ().extra).filter(function(x){ return x && s(x.url) === m[2]; })[0] || {}; extra.push({ k: s(was.k) || 'l' + Date.now().toString(36) + extra.length, g: s(was.g) || 'x', l: s(m[1]).slice(0, 40), url: m[2] }); }", 'save extra')
t = ed(t, "try { X().setCfg({ quickLinks: { urls: urls, extra: extra.slice(0, 20), cid: c || CID, ids: ids } }); }",
          "try { var q1 = cfgQ(), u1 = Object.assign({}, q1.urls); DEF.forEach(function(d){ delete u1[d.k]; }); q1 = Object.assign({}, q1, { urls: Object.assign(u1, urls), extra: extra.slice(0, 40), cid: c || CID, ids: ids, at: new Date().toISOString() }); keep(q1); X().setCfg({ quickLinks: q1 }); }", 'save')
t = ed(t, "/* clicks inside a strip (Marketing's own data-a handler never sees these: no data-a) */\n", "/* patch MKTPHONE: \"Website editor\" opens the CRM's own website page (the link stays for anyone who may not use it) */\nD.addEventListener('click', function(ev){ var t = ev.target && ev.target.closest && ev.target.closest('[data-web-edit]'); if (!t) return; try { if (W._gcWebEdit && W._gcWebEdit.state().can) { ev.preventDefault(); ev.stopPropagation(); W._gcWebEdit.open(); } } catch (e) { warn(e); } }, true);\n/* clicks inside a strip (Marketing's own data-a handler never sees these: no data-a) */\n", 'web click')
t = ed(t, "W._gcGQL = { links: links, cid:", "W._gcGQL = { links: links, all: all, keep: keep, cid:", 'api')
# 6. the phone app itself, right after the quick links
blk = rd('tools/mktphone_block.js').strip('\n')
m = re.search(r'<script id="gc-patch-mktphone">.*?</script><!-- /MKTPHONE -->', t, re.S)
if m: t = t[:m.start()] + blk + t[m.end():]
else: t = ed(t, '<script id="gc-patch-mktoffice">', blk + '\n<script id="gc-patch-mktoffice">', 'block')
# 7. Active jobs / GrayCo Photos: the photo he just took is there, and "See this job's photos" opens that job
ONE = "W._gcMktActive = { state:"
FR = "W._gcMktActive = { fresh: function(){ if (API.fresh) API.fresh(); }, one: function(id){ if (API.one) API.one(id); }, state:"
AA = "var backY = 0;\nACT['mka-big']"
AB = "API.fresh = function(){ G.at = GJ.at = 0; if (ST.d) ST.d.at = 0; };   /* patch MKTPHONE */\nAPI.one = function(id){ ST.one = id || ''; ST.big = ''; ST.pq = ''; ST.pf = 'all'; };\nvar backY = 0;\nACT['mka-big']"
t = ed(ed(t, ONE, FR, 'active api'), AA, AB, 'active one')
a = a0 = rd('tools/mktactive_block.js'); a = ed(ed(a, ONE, FR, 'active api copy'), AA, AB, 'active one copy')
if a != a0: wr('tools/mktactive_block.js', a); done += 1
if t != t0: wr('index.html', t); done += 1
c = c0 = rd('tools/mmtabs_tail.js'); c = ed(c, LA, LB, 'mmtabs_tail')
if c != c0: wr('tools/mmtabs_tail.js', c); done += 1
print('MKTPHONE: patched' if done else 'MKTPHONE: already patched')
