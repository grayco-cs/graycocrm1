#!/usr/bin/env python3
"""patch LSABADLATE (12/29): the PM marks HIS Google lead in the bar at the top of the open lead. His own box (LSAFLOW2) is hidden by the short lead page, and
the top bar had no Bad button once the office had said Good, so a PM who found a salesman on the line could not say so. Now: Bad stays after Good; his mark is
saved the way his own box did it (?lsamark: final, the dispute link by text); "✓ Disputed in Ads" (LSA2) closes it as before. Also: the box that asks why was folded away
by the short lead page, so pressing Bad did nothing anybody could see. Runs after LSASENDNOPH.
Test: tools/tests/test_LSAPMBTN.mjs. A second run says "already patched"."""
import pathlib, sys
h = pathlib.Path(__file__).resolve().parent.parent / 'index.html'; x = x0 = h.read_text()
BTN = """'<button type="button" data-lsa-b="%s" style="' + BT + 'border:1px solid #d1d5db;background:#fff;color:#111827">%s</button>'"""
L = [
 # the visible bar
 ("""color:#111827">👎 Bad lead</button>' : '') + (LS ? LS.heard(l.id)""",
  """color:#111827">👎 Bad lead</button>' : /* patch LSABADLATE */ !bad && (myG || admin() || (W._gcIsOfficeFull && W._gcIsOfficeFull())) && !/^(won|lost)/i.test(s(l.stage || l.status)) ? """ + BTN % ('bad', '👎 Bad lead') + """ : '') + (LS ? LS.heard(l.id)"""),
 ("""LS ? LS.sig(l) : ''""", """LS ? LS.sig(l) : '', myG ? 1 : 0, s(l.lsaDisputedAt)"""),
 ("""    var LS = W._gcLsaSend || null, sig = [""", """    var LS = W._gcLsaSend || null, myG = !!(W._gcLsaPm && W._gcLsaPm.my && W._gcLsaPm.my(l)), sig = ["""),
 ("""<b>📍 Google lead</b> <span style="color:#475569;font-size:13px">' + (bad ? """, """<b>📍 Google lead</b> <span style="color:#475569;font-size:13px">' + (bad && l.lsaDisputedAt ? 'Marked bad and closed.' : bad ? """),
 # a lead that is bad only because nobody answered our text: Google does not take that as a reason
 ("""(bad ? '⚖️ Dispute in Google LSA'""", """(bad && !(W._gcLeadVet && W._gcLeadVet.bad(l)) ? '⚖️ Dispute in Google LSA'"""),
 # the press
 ("""  if (b.getAttribute('data-lsa-b') === 'good') { if (admin()) {""",
  """  var myB = !admin() && W._gcLsaPm && W._gcLsaPm.my && W._gcLsaPm.my(lead(id)), sawB = function(){ try { if (W._gcNewLead) W._gcNewLead.seen(id); } catch (x) {} };   /* patch LSABADLATE */
  if (myB && b.getAttribute('data-lsa-b') === 'good') { b.disabled = true; W._gcLsaPm.mark(id, 'good').then(function(j){ if (!j || !j.ok) b.disabled = false; else sawB(); }); return; }
  if (b.getAttribute('data-lsa-b') === 'good') { if (admin()) {"""),
 ("""  pm(id, false, reason);\n  });""", """  if (myB) { W._gcLsaPm.mark(id, 'bad', s(reason)).then(function(j){ if (j && j.ok) sawB(); }); return; }   /* patch LSABADLATE */\n  pm(id, false, reason);\n  });"""),
 ("""mark: mark, bar: function(){ bar(true); } };""", """mark: mark, my: function(l){ return !!l && isMyLead(l); } /* patch LSABADLATE */, bar: function(){ bar(true); } };"""),
 # the short lead page folded the "why is it bad?" box away: the button looked dead
 ("""k === 'bid' || i === 'gc-lsa-dispute' ||""", """k === 'bid' || x.classList.contains('gc-bw') /* patch LSABADLATE */ || i === 'gc-lsa-dispute' ||"""),
 ("""+ '#gcl-drawer[data-lp]>#gc-lsa-dispute,#gcl-drawer[data-lp]>#gc-call-rec""", """+ '#gcl-drawer[data-lp]>.gc-bw,#gcl-drawer[data-lp]>#gc-lsa-dispute,#gcl-drawer[data-lp]>#gc-call-rec"""),
]
for a, b in L:
    if b in x: continue
    if x.count(a) != 1: sys.exit('LSABADLATE: anchor found %d times: %s' % (x.count(a), a[:70]))
    x = x.replace(a, b)
if x != x0: h.write_text(x)
print('LSABADLATE: ' + ('patched' if x != x0 else 'already patched'))
