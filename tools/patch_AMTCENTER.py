#!/usr/bin/env python3
"""patch AMTCENTER (owner 12/23: "when we make that proposal and contract the final contract amount should be centered, you sent it far right").
The final total / contract amount of every proposal and contract paper stands in the middle, in its own box: the GrayCo proposal (all templates),
the 5-page proposal, the estimate paper (builder and list), the plain text PDF, the client contract, the sub agreement, and the library's
agreements. The money columns stay on the right; no wording is changed. Also: a scope line whose price starts with $1 kept
its price (it was dropped and an empty total box printed instead). Also tools/estpdf_tail.js and tools/propterms.js (word-for-word copies) and the portal's
estimate card (portal.html). Idempotent. Run from the repository folder."""
import io, sys
BOX = 'box-sizing:border-box;max-width:5.4in;margin:16px auto 14px;padding:12px 18px;border:1.5px solid #1f2937;border-radius:8px;text-align:center;break-inside:avoid;page-break-inside:avoid'
ESTPDF = [
 ("  y += 6; line('TOTAL: ' + money(total), 13, true, 10);".replace("  y", "    y", 1),
  "    y += 8; if (y > 700) { doc.addPage(); y = 54; } doc.setDrawColor(31, 41, 55); doc.setLineWidth(1.2); doc.roundedRect(L + 72, y, Wd - 144, 40, 6, 6); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text('TOTAL: ' + money(total), L + Wd / 2, y + 25, { align: 'center' }); y += 62;   /* patch AMTCENTER */"),
]
# a line of $10,000-$19,999.99 (or $1,xxx) lost its price on the proposal: "$1" in the replacement text is a code
PT = [(r'''html = html.replace(/<ol class="scope">[\s\S]*?<\/ol>(?=\s*(<h2|<div class="total"))/, '<ol class="scope" data-gc-pt-lines="1">' + L.map(function(x){ return '<li class="trade"><div class="th"><span>' + esc(lineText(x)) + '</span></div></li>'; }).join('') + '</ol>');''',
  r'''html = html.replace(/<ol class="scope">[\s\S]*?<\/ol>(?=\s*(<h2|<div class="total"))/, function(){ return '<ol class="scope" data-gc-pt-lines="1">' + L.map(function(x){ return '<li class="trade"><div class="th"><span>' + esc(lineText(x)) + '</span></div></li>'; }).join('') + '</ol>'; });   /* patch AMTCENTER: a function — in a plain string the "$1" of "$14,400.00" was read as a code and the line lost its price */''')]
TOT = "+'.tot{font-size:18px;font-weight:bold;text-align:right;margin-top:12px;color:#16a34a}'"
TOT2 = "+'.tot{font-size:20px;font-weight:bold;color:#16a34a;" + BOX + "}'/* patch AMTCENTER */"
R = [
 # the GrayCo proposal (every template is made from it)
 ("'.total{margin:16px 0 12px;text-align:right;break-inside:avoid;page-break-inside:avoid}.total .trow{font-weight:700;font-size:12pt;margin:3px 0}.total .trow.tax{font-weight:400;font-size:11pt}.total .trow.inc{font-weight:400;font-size:10.5pt}'   /* patch PROPFIX: one clean right-aligned totals block, no rules */",
  "'.total{" + BOX + "}.total .trow{font-weight:700;font-size:13pt;margin:3px 0}.total .trow.tax{font-weight:400;font-size:11pt}.total .trow.inc{font-weight:400;font-size:10.5pt}'   /* patch PROPFIX: one clean totals block, no rules · patch AMTCENTER: centered in its own box */"),
 ("""'</ol><div class="total">The total amount of this Proposal is: '""", """'</ol><div class="total" style="font-weight:700;font-size:13pt;""" + BOX + """">The total amount of this Proposal is: '"""),
 # the 5-page proposal's estimate table
 ('<td style="padding:6px 10px;font-weight:800;font-size:12px;">TOTAL ${_?"ESTIMATED RESTORATION COST":"PROJECT INVESTMENT"}</td><td style="padding:6px 10px;text-align:right;font-weight:800;font-size:12px;">${te(g.contractAmt)}</td></tr></tfoot>',
  '<td colspan="2" data-gc-amt="1" style="padding:9px 10px;text-align:center;font-weight:800;font-size:15px;background:#fff;color:#0f1d2f;border:1.5px solid #1f2937;">TOTAL ${_?"ESTIMATED RESTORATION COST":"PROJECT INVESTMENT"}: ${te(g.contractAmt)}</td></tr></tfoot>'),
 # the client contract
 ("""      '<table>',
        '<tr><td style="width:40%"><b>Total Contract Price:</b></td><td style="font-size:16px;font-weight:800;color:#1a3a5f;">'+contractTotal+'</td></tr>',""",
  """      '<div data-gc-amt="1" style="font-size:18px;font-weight:800;color:#1f2937;""" + BOX + """"><b>Total Contract Price:</b> '+contractTotal+'</div>',   /* patch AMTCENTER */
      '<table>',"""),
 ("""+'<tr><td><b>Total Contract Price (contractor\\'s tax included)</b></td><td style="text-align:right;font-weight:800;color:#1a3a5f">'+fmt$(_tot)+'</td></tr>'""",
  """+'<tr><td colspan="2" style="text-align:center;font-weight:800;color:#1f2937"><b>Total Contract Price (contractor\\'s tax included):</b> '+fmt$(_tot)+'</td></tr>'"""),
 # the sub agreement (PDF)
 ("doc.setTextColor(15,36,64); doc.text('Contract Amount', m, y);\n        y+=18; doc.setFontSize(15); doc.setTextColor(22,163,74); doc.text(money(price), m, y);\n        y+=22;",
  "doc.setTextColor(15,36,64); doc.setDrawColor(31,41,55); doc.setLineWidth(1.2); doc.roundedRect(W/2-150, y-6, 300, 48, 6, 6); doc.text('Contract Amount', W/2, y+11, {align:'center'});   /* patch AMTCENTER */\n        y+=31; doc.setFontSize(16); doc.setTextColor(22,163,74); doc.text(money(price), W/2, y, {align:'center'});\n        y+=34;"),
 # the library's agreements: the "Contract amount" row becomes the box (built-in and edited copies alike)
 ("    var page = '<!doctype html><html><head><meta charset=\"utf-8\"><title>' + esc(t.name + (pj ? ' — ' + pj.name : '')) + '</title>' +",
  "    body = amtBox(body, t.name);   /* patch AMTCENTER */\n    var page = '<!doctype html><html><head><meta charset=\"utf-8\"><title>' + esc(t.name + (pj ? ' — ' + pj.name : '')) + '</title>' +"),
 ("/* the full printable page (letterhead + filled body) */\nfunction render(id, pid, opts){",
  "/* patch AMTCENTER: an agreement's \"Contract amount\" row stands alone, centered in its own box under the job's facts */\n"
  "function amtBox(body, name){\n"
  "  if (!/\\b(agreement|contract)\\b/i.test(s(name)) || /data-gc-amt=/.test(body)) return body;\n"
  "  return String(body).replace(/<tr>\\s*<td[^>]*>\\s*Contract amount\\s*<\\/td>\\s*<td[^>]*>((?:(?!<\\/td>)[\\s\\S])*)<\\/td>\\s*<\\/tr>((?:(?!<\\/table>)[\\s\\S])*<\\/table>)/i, function(m, v, rest){\n"
  "    return rest + '<div data-gc-amt=\"1\" style=\"font-size:14pt;font-weight:700;" + BOX + "\">Contract amount: ' + (s(v.replace(/<[^>]*>|&nbsp;/g, '')) ? v : '$ ____________') + '</div>'; });\n"
  "}\n/* the full printable page (letterhead + filled body) */\nfunction render(id, pid, opts){"),
] + ESTPDF + PT
def run(path, pairs, twice=()):
    t = io.open(path, encoding='utf-8', newline='').read(); t0 = t; n = 0
    for a, b in twice:
        c = t.count(a)
        if c: assert c == 2, (path, c, a[:60]); t = t.replace(a, b); n += 1
        else: assert t.count(b) == 2, (path, a[:60])
    for a, b in pairs:
        if b in t: continue
        assert t.count(a) == 1, (path, t.count(a), a[:110]); t = t.replace(a, b); n += 1
    if t != t0: io.open(path, 'w', encoding='utf-8', newline='').write(t)
    return n
n = run('index.html', R, [(TOT, TOT2)])
n += run('tools/estpdf_tail.js', ESTPDF)
n += run('tools/propterms.js', PT)
n += run('portal.html', [("h('div', { style: 'font-size:26px;font-weight:800;margin:8px 0 4px', 'data-est-total': '1', text: usd(x.total) })",
  "h('div', { style: 'font-size:26px;font-weight:800;text-align:center;margin:10px auto 8px;padding:10px 16px;max-width:22rem;border:1.5px solid var(--edge);border-radius:10px', 'data-est-total': '1', text: usd(x.total) })")])
print('patch AMTCENTER: %d change(s)' % n if n else 'patch AMTCENTER: already patched'); sys.exit(0)
