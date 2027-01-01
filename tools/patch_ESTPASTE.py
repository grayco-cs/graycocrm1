#!/usr/bin/env python3
"""Idempotent patch ESTPASTE (owner 12/28: "When we get the info from Claude estimate made there and we need a spot in CRM to enter it in here
so we don't miss exclusions etc there should be a couple ways to do estimates … I need to be able to use info from Claude in this CRM estimate
builder and then the off needs to be our proposal format"):
  1. The two blocks tools/estpaste_core.js (the reader) and tools/estpaste.js (the page) go in after the last </script>, word for word.
  2. "＋ New estimate" asks how: Line by line · From a template · Bring in from Claude, a PDF or Excel. The open estimate's bar has "Bring in";
     ⋯ More has "From Claude: the original". The builder's old "Claude Auto-Generate" buttons open the new page.
  3. doSave carries est.bring (the original, staff only); INTERNAL keeps it out of every customer copy; the brought-in prices are saved as
     prices (line.charge), so no paper ever prints a cost.
  4. The proposal: the standard paper printed a trade's COST when a line carried no price (typed in the builder): now its price. A brought-in
     estimate prints its whole scope and all its lines.
  5. The boxes: Unit cost, Qty and Category on a line and in "Add line item" show the whole number / word. A category that is not in the list
     stays itself. The line's words are shown as words (never as HTML).
  6. An open tab keeps the due date and the "submit to" boxes (they were lost when the tab was switched).
Usage: python3 tools/patch_ESTPASTE.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
B1, B2 = '<script id="gc-patch-estpaste-core">\n', '<script id="gc-patch-estpaste">\n'
core, ui = (open(os.path.join(ROOT, 'tools', f), encoding='utf-8').read().rstrip('\n') + '\n' for f in ('estpaste_core.js', 'estpaste.js'))
# the browser's / the phone's Back asks our page first (patch NAV would press its Cancel, and take the page away)
NAV = "  if (leaving) { try { history.back(); } catch (e) {} return; }\n  if (ownsBack()) {"
NAV2 = "  if (leaving) { try { history.back(); } catch (e) {} return; }\n  if (W._gcEstBring && W._gcEstBring.back && W._gcEstBring.back()) return;   /* patch ESTPASTE: one step back in there */\n  if (ownsBack()) {"
def nav():
    global t
    if NAV2 in t: return
    assert t.count(NAV) == 1, 'ESTPASTE: the Back of patch NAV'; t = t.replace(NAV, NAV2)
# "Edit" on a job's estimate: one that was just saved is in the builder's list before it is in the page's own list; it showed an empty page
JMP = "      if(est && window._gcOpenEstimateObj){ window._gcOpenEstimateObj(est); return; }\n"
JMP2 = JMP + "      try{ var _e3=window._gcEST3; if(_e3 && _e3.list && _e3.list().some(function(e){ return e && e.id===estId; })){ _e3.open(estId); return; } }catch(_e3x){}   /* patch ESTPASTE: just saved, not in the page's own list yet */\n"
def jump():
    global t
    if JMP2 in t: return
    assert t.count(JMP) == 1, 'ESTPASTE: _gcJumpToEstimates'; t = t.replace(JMP, JMP2)
# findable in the top search (the search block and tools/featsearch_block.js change together)
FS = [("  return out;\n}\n/* patch FINDALL: 6.", "  if (W._gcEstBring && W._gcEstBring.can && W._gcEstBring.can()) out.push({ kind: 'act', act: 'estpdf', ic: '📐', t: 'Add a PDF or text (new estimate)', d: 'Import, upload or paste an estimate or a scope; it is read into our estimate', where: '📐 Estimates' });   /* patch ESTPASTE */\n  return out;\n}\n/* patch FINDALL: 6."),
      ('var ACT = { away: function(){ W._gcAway.open(); },', 'var ACT = { estpdf: function(){ W._gcEstBring.open(); }, away: function(){ W._gcAway.open(); },')]
def find():
    global t
    q = os.path.join(ROOT, 'tools', 'featsearch_block.js'); c = open(q, encoding='utf-8').read(); c0 = c
    for a, b in FS:
        if b not in t: assert t.count(a) == 1, 'ESTPASTE: search ' + a[:50]; t = t.replace(a, b)
        if b not in c: assert c.count(a) == 1, 'ESTPASTE: search copy ' + a[:50]; c = c.replace(a, b)
    if c != c0: open(q, 'w', encoding='utf-8').write(c)
# the same stop on a commercial bid ("Send bid"): each way out of that window (send, send all, Gmail, ask an admin) goes through it
BG = [
 ("function buildPdf(c, est, b){\n  var name = pdfName(c, b), html = proposalHtml(est, b);\n",
  "function needPrice(e){ var n = e && e.bring ? arr(e.lines).filter(function(l){ return l && (l.unpriced || l.noQty) && !l.incl; }) : []; return n.length ? (n.length === 1 ? 'One line needs' : n.length + ' lines need') + ' a price or a quantity first: ' + n.slice(0, 3).map(function(l){ return s(l.desc).slice(0, 40); }).join(', ') + '. Price it, move it to the exclusions, or remove it.' : \"\"; }   /* patch ESTPASTE */\nfunction buildPdf(c, est, b){\n  var np = needPrice(est); if (np) return Promise.reject(new Error(np));   /* patch ESTPASTE */\n  var name = pdfName(c, b), html = proposalHtml(est, b);\n"),
 ("        if (bad2.length) { res(b2.id, '⚠️ ' + bad2.join('; '), true); return; }\n",
  "        if (bad2.length) { res(b2.id, '⚠️ ' + bad2.join('; '), true); return; }\n        if (needPrice(est)) { res(b2.id, needPrice(est), true); return; }   /* patch ESTPASTE */\n"),
 ("      if (t.hasAttribute('data-ask')) { if (!pick.length) {",
  "      if (t.hasAttribute('data-ask')) { if (needPrice(est)) { toast(needPrice(est), true); return; } /* patch ESTPASTE */ if (!pick.length) {"),
]
def bidgate():
    global t
    for a, b in BG:
        if b in t: continue
        assert t.count(a) == 1, 'ESTPASTE: Send bid ' + a[:60]; t = t.replace(a, b)
# a brought-in line with no price or quantity does not go to a customer inside the total, as if it were free
SG = "  if (W._gcEstSigned && W._gcEstSigned.is(e)) { toast('This estimate is signed. To add something, make a 🔁 change order.', true); return; }   /* patch ESTSIGNED */\n"
SG2 = SG + "  var _np = e.bring ? (e.lines || []).filter(function(l){ return l && (l.unpriced || l.noQty) && !l.incl; }) : []; if (_np.length) { toast((_np.length === 1 ? 'One line needs' : _np.length + ' lines need') + ' a price or a quantity first: ' + _np.slice(0, 3).map(function(l){ return s(l.desc).slice(0, 40); }).join(', ') + '. Price it, move it to the exclusions, or remove it.', true); return; }   /* patch ESTPASTE */\n"
def sendgate():
    global t
    if SG2 not in t: assert t.count(SG) == 1, 'ESTPASTE: openSend'; t = t.replace(SG, SG2)
    q = os.path.join(ROOT, 'tools', 'estpdf_tail.js'); c = open(q, encoding='utf-8').read()
    if SG2 not in c: assert c.count(SG) == 1, 'ESTPASTE: openSend (copy)'; open(q, 'w', encoding='utf-8').write(c.replace(SG, SG2))
if B2 in t:
    a = t; nav(); jump(); sendgate(); bidgate(); find()
    for b, src in ((B1, core), (B2, ui)):   # the edits are in; keep the two blocks equal to their files
        i = t.index(b) + len(b); j = t.index('</script>', i); t = t[:i] + src + t[j:]
    if t == a: print('ESTPASTE: already patched')
    else: open(p, 'w', encoding='utf-8').write(t); print('ESTPASTE: blocks refreshed from tools/')
    sys.exit(0)
PT = []
def once(old, new, copy=False):
    global t
    c = t.count(old); assert c == 1, ('ESTPASTE anchor', c, old[:140]); t = t.replace(old, new)
    if copy: PT.append((old, new))

# the list, the bar, the menus
once("if (a === 'new') newEst(); else if (a === 'quick')", "if (a === 'new') { if (W._gcEstBring && W._gcEstBring.can()) menuEl(l, W._gcEstBring.ways()); else newEst(); } /* patch ESTPASTE: the ways to start */ else if (a === 'quick')")
# the bar keeps Send, PDF and More only (calm pages): "Add a PDF or text" is under ＋ New estimate and ⋯ More
once("if (a === 'new') newEst('', { full: true }); else if (a === 'send') send();", "if (a === 'new') newEst('', { full: true }); else if (a === 'bring') { if (W._gcEstBring) W._gcEstBring.open({ here: true }); } /* patch ESTPASTE */ else if (a === 'send') send();")
once("  menuEl(anchor, (ep ? ep.more() : []).concat([\n", "  menuEl(anchor, (ep ? ep.more() : []).concat(W._gcEstBring && W._gcEstBring.can() ? [['Add a PDF or text', function(){ W._gcEstBring.open({ here: true }); }]].concat(W._gcEstBring.has() ? [['The original PDF or text', function(){ W._gcEstBring.original(); }, 'staff only']] : []) : []).concat([\n")
once("  open: openEst, newEst: newEst, list: allEsts,", "  open: openEst, newEst: newEst, toList: toList, drop: function(){ M.sess = null; } /* patch ESTPASTE */, list: allEsts,")
once("QE.fits(qe) && !esIs(qe)) { flush(); QE.open(", "QE.fits(qe) && !esIs(qe) && !qe.bring /* patch ESTPASTE */) { flush(); QE.open(")
once("function openClaudeAutoModal(){qs('claude-auto-modal').classList.add('open');}", "function openClaudeAutoModal(){ if(window._gcEstBring&&window._gcEstBring.open({here:true})) return;   /* patch ESTPASTE */ qs('claude-auto-modal').classList.add('open');}")

# saving
once("['lowBidLog','lowBidSF',/* patch LOWBID */", "['bring',/* patch ESTPASTE */'lowBidLog','lowBidSF',/* patch LOWBID */")
once("  try{ if(window._gcMathOnSave) window._gcMathOnSave(); }catch(_ms){}   /* patch ESTMATH */\n", "  try{ if(window._gcMathOnSave) window._gcMathOnSave(); }catch(_ms){}   /* patch ESTMATH */\n  try{ if(window._gcEstBring) window._gcEstBring.ms(); }catch(_eb){}   /* patch ESTPASTE: a brought-in price stays the price */\n")
once("  try{ if(window._gcLowBid&&window._gcLowBid.onSave) window._gcLowBid.onSave(est,_slot); }catch(_lb){}", "  try{ if(window._gcEstBring) window._gcEstBring.onSave(est); }catch(_eb){}   /* patch ESTPASTE: the original, and every line's price */\n  try{ if(window._gcLowBid&&window._gcLowBid.onSave) window._gcLowBid.onSave(est,_slot); }catch(_lb){}")
once("function renderSummary(){try{try{window._gcLowBid", "function renderSummary(){try{try{window._gcEstBring&&window._gcEstBring.ms();}catch(_eb){}/* patch ESTPASTE */try{window._gcLowBid")
once("    address:qs('ej-address')?.value||'',po:qs('ej-po')?.value||'',\n    state:qs('ej-state')", "    address:qs('ej-address')?.value||'',po:qs('ej-po')?.value||'',\n    due:(qs('ej-due')||{}).value||'',subToCompany:(qs('ej-subto-company')||{}).value||'',subToContact:(qs('ej-subto-contact')||{}).value||'',subToEmail:(qs('ej-subto-email')||{}).value||'',   /* patch ESTPASTE: loadSlotState reads these four; they were lost when the tab was switched */\n    state:qs('ej-state')")
once("subToContact|versions|estin|activity)$/;", "subToContact|versions|estin|bring|activity)$/;   /* patch ESTPASTE: bring = the original answer, staff only */")

# a line in the builder
once("l.qty=parseFloat(l.qty)||((l.pb||(l.calc&&l.calc.from==='planbuilder'))&&+l.qty===0?0:1);", "l.qty=parseFloat(l.qty)||((l.pb||l.noQty/* patch ESTPASTE */||(l.calc&&l.calc.from==='planbuilder'))&&+l.qty===0?0:1);")
once("_ebl.qty=parseFloat(_ebl.qty)||1;", "_ebl.qty=parseFloat(_ebl.qty)||(_ebl.noQty?0:1);")
once("onclick=\"editDesc('${l.id}',this)\">${l.desc}${taxNote}</div>", "onclick=\"editDesc('${l.id}',this)\">${_gcEsc(l.desc)}${taxNote}</div>")
once("""            <span class="badge ${catClr(l.cat)}">${l.cat}</span>
            <span class="badge ${typeClr(l.type||'labor')}">""", """            <span class="badge ${catClr(l.cat)}">${_gcEsc(l.cat)}</span>
            <span class="badge ${typeClr(l.type||'labor')}">""")
once('''${l.calcNote?`<span style="font-size:10px;color:var(--text2)">${l.calcNote}</span>`:''}''', '''${l.calcNote?`<span style="font-size:10px;color:var(--text2)">${_gcEsc(l.calcNote)}</span>`:''}''')
once('''style="width:52px;margin-top:2px" onchange="ul('${l.id}','qty',parseFloat(this.value)||0)">''', '''style="width:88px;margin-top:2px${l.noQty&&!l.qty?';border-color:var(--red)':''}" onchange="ul('${l.id}','qty',parseFloat(this.value)||0)">${l.noQty&&!l.qty?'<div style="color:var(--red);font-weight:700;font-size:9px">! NEEDS QTY</div>':''}''')
once('''${l.cost===0&&l.type!=='sub'?'<span style="color:var(--red);font-weight:700">! NEEDS PRICE</span>':''}''', '''${l.cost===0&&(l.type!=='sub'||l.unpriced)&&!l.incl/* patch ESTPASTE */?'<span style="color:var(--red);font-weight:700">! NEEDS PRICE</span>':''}''')
once('''style="width:65px;margin-top:2px;${l.cost===0?''', '''style="width:136px;margin-top:2px;${l.cost===0?''')   # 9,999,999.99 whole
once('''border-radius:3px;background:var(--bg);color:var(--text);margin-top:2px;max-width:90px" onchange="ul('${l.id}','cat',this.value)">''', '''border-radius:3px;background:var(--bg);color:var(--text);margin-top:2px;min-width:124px;max-width:220px" onchange="ul('${l.id}','cat',this.value)">''')
once("""'Demolition','Gutters','Landscaping','Cabinets','Sub','Travel'].map(c=>'<option'+( c===l.cat?' selected':'')+'>'+c+'</option>').join('')}""", """'Demolition','Gutters','Landscaping','Cabinets','Sub','Travel'].reduce((a,c)=>a.indexOf(c)<0?a.concat(c):a,l.cat?[l.cat]:[])/* patch ESTPASTE: its own category stays */.map(c=>'<option'+( c===l.cat?' selected':'')+'>'+_gcEsc(c)+'</option>').join('')}""")

# our proposal
# the trades' prices on the paper: patch COSTPAPER (window._gcPriceLines) does it now
once("seen[k] = 1; return true; }).slice(0, 14);\n", "seen[k] = 1; return true; }).slice(0, est.bring ? 9999 : 14);   /* patch ESTPASTE: a brought-in estimate prints every line */\n")
once("(scopeSummary? '<div><b>Scope:</b> '+esc(scopeSummary)+'</div>' : '')", "(scopeSummary? '<div><b>Scope:</b> '+(est.bring && est.scope && est.scope.text ? esc(est.scope.text).replace(/\\n/g,'<br>') : esc(scopeSummary))/* patch ESTPASTE: the whole scope */+'</div>' : '')")
once("return { desc: d, cat: s(l.cat), qty: x.q, unit: unit, unitPrice: up, charge: r2(x.c),", "return { desc: d, cat: s(l.cat), qty: x.q, lump: l.src === 'bring' && Math.abs(r2(up) * x.q - x.c) > 0.02 /* patch ESTPASTE: never a unit price that does not multiply to its total */, unit: unit, unitPrice: up, charge: r2(x.c),", True)
once("  if (x.qty !== 1 || u) return x.desc + ' — '", "  if (x.lump) return x.desc + ' — ' + (+x.qty.toFixed(2)) + ' ' + (u || 'EA') + ' = ' + money(x.charge);   /* patch ESTPASTE */\n  if (x.qty !== 1 || u) return x.desc + ' — '", True)
once("cnt('excl', 'exclusion', 'exclusions') + (own ?", "cnt('excl', 'exclusion', 'exclusions') + (function(){ var n = val('scope-exc').split('\\n').filter(function(x){ return s(x); }).length; return n ? ' + ' + n + ' of this job' : ''; })() /* patch ESTPASTE */ + (own ?", True)

STYLE = '<style id="gc-patch-estpaste-css">/* patch ESTPASTE: Add line item — Category and Unit cost show the whole word / number */@media(min-width:1000px){html #gc-est-overlay #add-line-form>div:has(>.f>#nl-cat){grid-template-columns:minmax(200px,2fr) 124px 166px 112px 150px 146px!important}}@media(min-width:600px) and (max-width:999px){html #gc-est-overlay #add-line-form>div:has(>.f>#nl-cat){grid-template-columns:repeat(3,minmax(0,1fr))!important}}#gc-est3-acts [data-a=bring]{white-space:nowrap}@media(max-width:760px){html #gc-est-overlay .elm input.li[onchange*="\'qty\'"]{width:104px!important}}</style>\n'
nav(); jump(); sendgate(); bidgate(); find()
i = t.rindex('</script>') + len('</script>')
t = t[:i] + '\n' + B1 + core + '</script>\n' + B2 + ui + '</script>\n' + STYLE.rstrip('\n') + t[i:]
open(p, 'w', encoding='utf-8').write(t)
q = os.path.join(ROOT, 'tools', 'propterms.js'); c = open(q, encoding='utf-8').read()
for a, b in PT:
    if b in c: continue
    assert c.count(a) == 1, ('propterms.js', c.count(a), a[:90]); c = c.replace(a, b)
open(q, 'w', encoding='utf-8').write(c)
q = os.path.join(ROOT, 'tools', 'estpdf_tail.js'); c = open(q, encoding='utf-8').read()
if 'estin|bring|' not in c:
    assert c.count('subToContact|versions|estin|activity)$/;') == 1; open(q, 'w', encoding='utf-8').write(c.replace('subToContact|versions|estin|activity)$/;', 'subToContact|versions|estin|bring|activity)$/;   /* patch ESTPASTE: bring = the original answer, staff only */'))
print('ESTPASTE: patched')
