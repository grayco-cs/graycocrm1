#!/usr/bin/env python3
"""Idempotent patch ESTFIX6 (owner 12/14, binding): on top of ESTFIX5 (run tools/patch_ESTFIX5.py first) —
  A. the 🤖 auto-estimate no longer carries ESTFIX5's sent-proposal price suggestions ("Use it" is gone; estfix5-ui.js removed);
  B. the auto-estimate's price book = the Rate Book (materials) + Products + the builder's Price Log / supplier prices, each with its date —
     the Labor Rates are no longer offered (labor is never priced);
  C. labor / install lines come back "🔎 Sub needed" (a sub quote fills them) — the review list is /estfix6-ui.js;
  D/F/G. /estfix6-core.js + /estfix6-ui.js on the page (GC only when prime, 📐 Plans → scope text, 🧪 Accuracy check).
Second run prints "already patched"."""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* __GC_PATCH_ESTFIX6__ */'
if MARK in src:
    print('already patched'); sys.exit(0)
if '__GC_PATCH_ESTFIX5__' not in src:
    print('run tools/patch_ESTFIX5.py first'); sys.exit(1)

R = [
  # the made-line mapping (ESTFIX5's text): no suggestion; sub-needed / price source / kind instead
  ("reviewMark: l.mark || '⚠', reviewWhy: l.markWhy || '', suggested: l.suggested || null, qtyStated: l.qtyStated !== false, /* __GC_PATCH_ESTFIX5__ */",
   "reviewMark: l.mark || '⚠', reviewWhy: l.markWhy || '', subNeeded: !!l.subNeeded, priceSrc: l.priceSrc || null, lineKind: l.kind || '', supplier: l.priceSrc && l.store ? l.store : undefined, qtyStated: l.qtyStated !== false, /* __GC_PATCH_ESTFIX5__ */ " + MARK),
  ("calcNote: l.priceNeeded ? 'price needed — not in the Rate Book / Products / Labor Rates' : 'price from ' + (l.from || 'rate book') + ': ' + l.book }; });",
   "calcNote: l.subNeeded ? '🔎 Sub needed — labor is never priced; a sub quote fills it (📢 Put on bid portal)' : l.priceNeeded ? 'price needed — not in your Rate Book / Products / Price Log' : 'material price: ' + ((l.priceSrc && l.priceSrc.label) || l.from || 'rate book') }; });"),
  ("say('Reading your takeoff — prices only from your Rate Book, Products and Labor Rates…');",
   "say('Reading your takeoff — material prices only from your Rate Book, Products and Price Log; labor = 🔎 Sub needed…');"),
  ("try { if (prev && W._gcEstFix5) W._gcEstFix5.preview(made, prev); } catch (e) { warn(e); }",
   "try { if (prev && W._gcEstFix6) W._gcEstFix6.preview(made, prev); } catch (e) { warn(e); }"),
  # the book: no labor rates; dates + the Price Log / supplier prices
  ("try { if (typeof rates !== 'undefined') arr(rates).forEach(function(r){ if (r && r.desc) out.push({ desc: r.desc, cost: num(r.cost), unit: r.unit, cat: r.cat, type: r.type, from: 'rate book' }); }); } catch (e) {}",
   "try { if (typeof rates !== 'undefined') arr(rates).forEach(function(r){ if (r && r.desc && String(r.type || 'material').toLowerCase() !== 'labor') out.push({ desc: r.desc, cost: num(r.cost), unit: r.unit, cat: r.cat, type: r.type || 'material', from: 'rate book', date: String(r.updatedAt || r.lastSeen || r.date || '').slice(0, 10) }); }); } catch (e) {}"),
  ("try { arr(crm().customProducts || W._gcAllProducts).forEach(function(p){ if (p && p.name) out.push({ desc: p.name, cost: num(p.cost), unit: p.unit, cat: p.cat, type: 'material', from: 'products' }); }); } catch (e) {}",
   "try { arr(crm().customProducts || W._gcAllProducts).forEach(function(p){ if (p && p.name) out.push({ desc: p.name, cost: num(p.cost), unit: p.unit, cat: p.cat, type: 'material', from: /web|online|search/i.test(String(p.source || p.src || p.addedFrom || '')) ? 'web price search' : 'products', date: String(p.priceDate || p.updatedAt || p.lastChecked || p.date || '').slice(0, 10), store: String(p.store || p.vendor || p.supplier || '') }); }); } catch (e) {}"),
  ("try { arr(crm().laborRates).forEach(function(l){ var n = s(l && (l.name || l.role || l.desc)); if (n) out.push({ desc: n, cost: num(l.rate || l.cost), unit: s(l.unit) || 'per hour', cat: 'Labor', type: 'labor', from: 'labor rates' }); }); } catch (e) {}",
   "try { if (typeof matLog !== 'undefined') arr(matLog).forEach(function(m){ if (m && m.desc && String(m.type || 'material').toLowerCase() === 'material') out.push({ desc: m.desc, cost: num(m.cost), unit: m.unit, cat: m.cat, type: 'material', from: m.supplier ? 'supplier quote' : 'price log', date: String(m.invoiceDate || m.lastSeen || '').slice(0, 10), store: s(m.supplier) }); }); } catch (e) {}   /* patch ESTFIX6: no Labor Rates — labor is never priced */"),
  ('<script src="estfix5-ui.js"></script>   <!-- patch ESTFIX5: ✅ / ⚠ review of the 🤖 auto-estimate lines + "Use it" for a suggested sell price -->',
   '<script src="estfix6-core.js"></script>   <!-- patch ESTFIX6: the owner\'s 12/14 pricing + accuracy rules (window.GCEstFix6) -->\n<script src="estfix6-ui.js"></script>   <!-- patch ESTFIX6: 🤖 review (material from our books · 🔎 Sub needed · GC only when prime), 📐 Plans → scope text, 🧪 Accuracy check -->'),
]
for a, b in R:
    assert src.count(a) == 1, ('anchor count != 1', a[:70], src.count(a))
for a, b in R:
    src = src.replace(a, b, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched')
