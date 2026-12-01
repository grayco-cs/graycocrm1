# BIDGCS (owner 12/1, a PlanHub bid lead: "SAYS 4 GCS BUT 3 ARE website or architects, Linkous is a GC, so I need the links to where
# these bids come from so our estimator can click whoever it is we have to bid for."):
#   1. the BIDGCS block (tools/patch_BIDGCS_block.html) with netlify/functions/_lib/bid-gcs.js inlined word for word
#      (window._gcBidGcsCore) and the page side (window._gcBidGcs: the "?" chip's remembered answers, the drawer's Bid to / Plans & links)
#   2. Leads list: the Bid-to column counts only GCs (plan rooms / architects / owners out, "?" for a name nobody is sure of)
#   3. the lead drawer: "Bid to: 🏢 1 GC: …" + the "?" chips + "via PlanHub · Architect: …"; Plans & links grouped by whose
#   4. BIDMERGE: the 🔗 N GCs chip / "GCs invited us" list count the same GCs; a lead copied from the Lead Inbox keeps each link's
#      whose (gc) / what and each GC row's kind
# Read-time only: nothing stored on a lead is changed. Usage: python3 tools/patch_BIDGCS.py (repo root; each anchor exactly once)
import os
HERE = os.path.dirname(os.path.abspath(__file__))
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert 'gc-patch-bidgcs' not in s, 'BIDGCS is applied already'

def once(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:100])
    s = s.replace(a, b)

# 1. the block, with the core word for word
core = open(os.path.join(HERE, '..', 'netlify', 'functions', '_lib', 'bid-gcs.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in core.lower()
blk = open(os.path.join(HERE, 'patch_BIDGCS_block.html'), encoding='utf-8').read().rstrip('\n') + '\n'
B = '/* __BIDGCS_CORE_BEGIN__ netlify/functions/_lib/bid-gcs.js, inlined word for word: */\n'
E = '/* __BIDGCS_CORE_END__ */'
assert blk.count(B) == 1 and blk.count(E) == 1
blk = blk.replace(B + E, B + core + '\n' + E)
once('<script id="gc-patch-lsaleads">', blk + '<script id="gc-patch-lsaleads">')

# 2. the Leads list's Bid-to column
once("  var all = rawLeads(), key = refId(all) + '|' + OVL_V + '|' + (B ? JSON.stringify(B).length : 0) + '|' + GEO.ver;",
     "  var all = rawLeads(), key = refId(all) + '|' + OVL_V + '|' + (B ? JSON.stringify(B).length : 0) + '|' + GEO.ver + '|' + (W._gcBidGcs ? W._gcBidGcs.ver() : 0);   /* patch BIDGCS: + a remembered GC / not-a-GC answer */")
once("    var add = function(c){ c = s(c); var k = lcCoKey(c); if (k && !own[k]) own[k] = c; };",
     "    var add = function(c){ c = s(c); if (c && W._gcBidGcs && !W._gcBidGcs.maybeGc(c, l, inboxOf(l))) return; var k = lcCoKey(c); if (k && !own[k]) own[k] = c; };   /* patch BIDGCS: a plan room / architect / owner is never a GC we bid to */")
once("  if (names.length > 1) return { txt: names.length + ' GCs', names: names, k: low(names.length + ' gcs') };",
     "  if (W._gcBidGcs && names.length) { var bg = W._gcBidGcs.bidCell(names, l, r.to, inboxOf(l)); if (bg.sure.length || bg.unsure.length) return bg; }   /* patch BIDGCS: only sure GCs counted; \"?\" for a name nobody is sure of */\n"
     "  if (names.length > 1) return { txt: names.length + ' GCs', names: names, k: low(names.length + ' gcs') };")

once("Object.keys(LC_GONE).length, s(inboxRaw()).length, Math.floor(Date.now() / 6e5)]",
     "Object.keys(LC_GONE).length, s(inboxRaw()).length, Math.floor(Date.now() / 6e5), W._gcBidGcs ? W._gcBidGcs.ver() : 0]")   # the list again after a remembered answer

# 3. the drawer
once("    + '<div class=\"kv\"><span>Bid to:</span> ' + (bc.names.length > 1 ? '🏢 ' + esc(bc.names.length + ' GCs: ' + bc.names.join(' · ')) : esc(bc.txt || '—')) + (prRow ? '' : '') + '</div>'",
     "    + (W._gcBidGcs ? W._gcBidGcs.bidToHtml(l, inboxOf(l), bc.sure ? bc.sure.concat(bc.unsure) : bc.names, bc.txt) : '<div class=\"kv\"><span>Bid to:</span> ' + (bc.names.length > 1 ? '🏢 ' + esc(bc.names.length + ' GCs: ' + bc.names.join(' · ')) : esc(bc.txt || '—')) + '</div>')   /* patch BIDGCS */")
once("    + '<div class=\"gclu-plans\"><div class=\"kv\"><span>Plans & links:</span></div>' + secBody(pl) + '</div>'\n    + '</section>' : '')",
     "    + '<div class=\"gclu-plans\"><div class=\"kv\"><span>Plans & links:</span></div>' + (W._gcBidGcs ? W._gcBidGcs.plansHtml(l, inboxOf(l), secBody(pl), bc.sure ? bc.sure.concat(bc.unsure) : bc.names) : secBody(pl)) + '</div>'   /* patch BIDGCS: grouped by whose */\n    + '</section>' : '')")

# 4. BIDMERGE: the chip / list; the lead copy keeps whose / what / kind
once("function gcsOf(l){ if (!l) return []; if (arr(l.gcs).length) return arr(l.gcs); return BM.isBidLead(l) && (s(l.dueToCompany) || s(l.gc)) ? BM.seedGcs(l) : []; }",
     "function gcsOf0(l){ if (!l) return []; if (arr(l.gcs).length) return arr(l.gcs); return BM.isBidLead(l) && (s(l.dueToCompany) || s(l.gc)) ? BM.seedGcs(l) : []; }\n"
     "function gcsOf(l){ var G = gcsOf0(l); return W._gcBidGcs ? W._gcBidGcs.gcRows(G, l) : G; }   /* patch BIDGCS: plan rooms / architects / owners are not GCs */")
once("function sumOf(l){ if (SUMS && l && typeof l === 'object') { var c = SUMS.get(l); if (c) return c; } var m = BM.summary({ gcs: gcsOf(l), trades: arr(l.trades) }); if (SUMS && l && typeof l === 'object') SUMS.set(l, m); return m; }",
     "function sumOf(l){ var v = W._gcBidGcs ? W._gcBidGcs.ver() : 0; if (SUMS && l && typeof l === 'object') { var c = SUMS.get(l); if (c && c.v === v) return c.m; } var m = BM.summary({ gcs: W._gcBidGcs ? W._gcBidGcs.sureRows(gcsOf(l), l) : gcsOf(l), trades: arr(l.trades) }); if (SUMS && l && typeof l === 'object') SUMS.set(l, { v: v, m: m }); return m; }   /* patch BIDGCS: the count is the sure GCs */")
once("  l.plansLinks = arr(it.plansLinks).map(function(x){ return { url: x.url, label: x.label, board: x.board }; }).slice(0, 25);",
     "  l.plansLinks = arr(it.plansLinks).map(function(x){ var y = { url: x.url, label: x.label, board: x.board }; if (x.gc) y.gc = x.gc; if (x.what) y.what = x.what; return y; }).slice(0, 25);   /* patch BIDGCS: + whose / what */")
once("  if (arr(it.gcs).length) l.gcs = arr(it.gcs).slice(0, 40).map(function(g){ return { key: s(g.key), name: s(g.name), contact: s(g.contact), email: s(g.email), phone: s(g.phone), due: s(g.due), trades: arr(g.trades).slice(0, 30), packages: arr(g.packages).slice(0, 8), link: s(g.link), source: s(g.source), at: s(g.at) }; });",
     "  if (arr(it.gcs).length) l.gcs = arr(it.gcs).slice(0, 40).map(function(g){ return Object.assign({ key: s(g.key), name: s(g.name), contact: s(g.contact), email: s(g.email), phone: s(g.phone), due: s(g.due), trades: arr(g.trades).slice(0, 30), packages: arr(g.packages).slice(0, 8), link: s(g.link), source: s(g.source), at: s(g.at) }, g.kind ? { kind: s(g.kind), kindSure: !!g.kindSure, kindWhy: s(g.kindWhy) } : {}); });   /* patch BIDGCS: + what kind of party */")

open(p, 'w', encoding='utf-8').write(s); print('BIDGCS applied')
