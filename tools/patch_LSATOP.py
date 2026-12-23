#!/usr/bin/env python3
"""LSATOP (owner 12/23, a Google lead open: "im supposed to see the lsa link from here so i can qualify it").
The lead page put the Google LSA bar under "More on this lead". It is on top again, short: the Google link, Good lead, Bad lead.
The call box (listen) is on top too when there is something to play. Changes index.html and tools/leadpage_block.js. Safe to run twice."""
import sys
MARK = '/* patch LSATOP */'
def swap(t, a, b, w):
    if t.count(a) != 1: sys.exit('LSATOP: anchor not found once (%d): %s' % (t.count(a), w))
    return t.replace(a, b)
G_A = "k === 'contact' || k === 'bid' || i === 'gcbf-lead'"
G_B = "k === 'contact' || k === 'bid' || i === 'gc-lsa-dispute' || (i === 'gc-call-rec' && D.getElementById('gc-lsa-dispute') && x.querySelector('[data-rec-play],[data-rec-google]')) " + MARK + " || i === 'gcbf-lead'"
C_A = "#gcl-drawer[data-lp]>[data-lps=contact]{order:1}"
C_B = "#gcl-drawer[data-lp]>#gc-lsa-dispute,#gcl-drawer[data-lp]>#gc-call-rec:not([data-lpg]){order:1;flex:0 0 auto;margin:10px 16px 0!important}" + C_A
def block(t):
    return swap(swap(t, G_A, G_B, 'group'), C_A, C_B, 'css')
p = 'tools/leadpage_block.js'; t = open(p, encoding='utf-8').read()
if MARK in t: print(p, 'already patched')
else: open(p, 'w', encoding='utf-8').write(block(t)); print(p, 'patched')
p = 'index.html'; t = open(p, encoding='utf-8').read()
if MARK in t: print(p, 'already patched'); sys.exit(0)
t = block(t)
t = swap(t, "if (have && have.getAttribute('data-id') === s(l.id)) return; if (have) have.remove();\n",
 "var sig = [s(l.id), s(l.lsaCheck), lsaLinkOf(l), s(l.lostReason)].join('|'); if (have && have.getAttribute('data-sig') === sig) return; if (have) have.remove();   /* patch LSATOP */\n", 'sig')
i = t.index("    var b = D.createElement('div'); b.id = 'gc-lsa-dispute';"); j = t.index("    d.insertBefore(b, d.firstChild);", i)
if j - i > 2500: sys.exit('LSATOP: bar not as expected')
t = t[:i] + """    var b = D.createElement('div'); b.id = 'gc-lsa-dispute'; b.setAttribute('data-id', s(l.id)); b.setAttribute('data-sig', sig);
    var open1 = !bad && l.lsaCheck !== 'good' && !/^(won|lost)/i.test(s(l.stage || l.status)), BT = 'display:inline-flex;align-items:center;justify-content:center;flex:1 1 130px;box-sizing:border-box;min-height:44px;padding:0 12px;border-radius:10px;font:700 14px Inter,Arial,sans-serif;text-decoration:none;cursor:pointer;';
    b.style.cssText = 'margin:0 0 10px;padding:10px 12px;border-radius:12px;border:1px solid ' + (bad ? '#fca5a5' : '#e5e7eb') + ';background:' + (bad ? '#fef2f2' : '#f9fafb') + ';font:14px Inter,Arial,sans-serif;color:#0f172a;display:flex;flex-wrap:wrap;gap:8px;align-items:center';
    b.innerHTML = '<div style="flex:1 1 100%"><b>📍 Google lead</b> <span style="color:#475569;font-size:13px">' + (bad ? 'Marked bad. Dispute it in Google within about 30 days to get the charge back.' : l.lsaCheck === 'good' ? '✅ Good lead' : own ? 'Listen in Google, then mark it.' : 'Google opens your list of leads: find this one by the time.') + '</span></div>'
      + '<a href="' + esc(lsaLinkOf(l)) + '" target="_blank" rel="noopener" style="' + BT + 'border:1px solid #166534;background:#166534;color:#fff">' + (bad ? '⚖️ Dispute in Google LSA' : 'Open in Google LSA') + ' ↗</a>'
      + (open1 ? '<button type="button" data-lsa-b="good" style="' + BT + 'border:1px solid #d1d5db;background:#fff;color:#111827">👍 Good lead</button><button type="button" data-lsa-b="bad" style="' + BT + 'border:1px solid #d1d5db;background:#fff;color:#111827">👎 Bad lead</button>' : '');
""" + t[j:]
open(p, 'w', encoding='utf-8').write(t); print(p, 'patched')
