#!/usr/bin/env python3
"""Idempotent patch ONEPRICE (owner 12/23, Owner 2's computer):
  "I added a proposal in estimate … it read it correctly but didn't read the one final price we had … Don't have lines after each line item
   for pricing if we didn't add … the project exclusions should be below the proposal amount" · "If we don't have pricing lines on the one we
   attach then there is none we just did a total proposal price" · "Be able to edit it from this screen too once we pop out a proposal" ·
  "Be able to also enter a custom draw schedule … by %" · "Be able to create our own draw schedules on here when we are creating jobs"
  1. New estimate: "One price for the whole job" (quick.total). Our own proposal, attached, fills it with the total it says. Another company's
     total stays "reference only" with one button to use it.
  2. The paper: a trade with no price prints with no price line; the exclusions are one list right under the amount.
  3. The proposal screen: click any words (project, trades, lines, prices, the total, exclusions, notes) and type; it saves by itself.
  4. Draw schedule "Custom — type your own %": the estimate builder, the new-estimate form, and + New Project. Each payment says at what %
     of the job it is due, and the job's % bills it like any other schedule.
The word-for-word copies (tools/quickest_tail.js, estany.js, propterms.js, payterms_tail.js, netlify/functions/_lib/payterms.js) get the same edits.
Usage: python3 tools/patch_ONEPRICE.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
t = open(p, encoding='utf-8').read()
if '/* patch ONEPRICE */' in t:
    print('ONEPRICE: already patched'); sys.exit(0)
copies = {}
def cp(f):
    if f not in copies: copies[f] = open(os.path.join(ROOT, f), encoding='utf-8').read()
    return copies[f]
def once(f, old, new):
    """one edit, in index.html and (when given) in the word-for-word copy"""
    global t
    assert t.count(old) == 1, ('ONEPRICE anchor', f, t.count(old), old[:160]); t = t.replace(old, new)
    if f:
        c = cp(f); assert c.count(old) == 1, ('ONEPRICE copy anchor', f, c.count(old), old[:160]); copies[f] = c.replace(old, new)
QE, EA, PT, PY, PC = 'tools/quickest_tail.js', 'tools/estany.js', 'tools/propterms.js', 'tools/payterms_tail.js', 'netlify/functions/_lib/payterms.js'

# ── 1. the one price ──
once(QE, "function qTotal(st){ return r2(st.sections.reduce(function(a, x){ var p = priceOf(x); return a + (p || 0); }, 0)); }",
"""/* patch ONEPRICE */ function secsSum(L){ return r2(arr(L).reduce(function(a, x){ return a + (priceOf(x) || 0); }, 0)); }
/* one price for the whole job (st.total): it is the total until every trade has its own price */
function lumpOf(x){ var n = num(x && x.total), L = arr(x && x.sections); return !(n > 0) || (L.length && L.every(function(q){ return priceOf(q) != null; })) ? 0 : r2(n); }
function qTotal(st){ return lumpOf(st) || secsSum(st.sections); }""")
once(QE, "Array.isArray(e.quick.sections) && Math.abs(arr(e.quick.sections).reduce(function(a, x){ return a + num(x.price); }, 0) - num(e.totalCharge)) < 0.05); }",
         "Array.isArray(e.quick.sections) && Math.abs((lumpOf(e.quick) || arr(e.quick.sections).reduce(function(a, x){ return a + num(x.price); }, 0)) - num(e.totalCharge)) < 0.05); }")
once(QE, "sections: stx.sections.map(secOf), exc: '', deposit: '',", "sections: stx.sections.map(secOf), total: '', exc: '', deposit: '',")
once(QE, "    exc: s(q.exc), deposit: s(q.deposit), margin: s(q.margin), pay: q.pay", "    total: s(q.total), schedKey: e.drawPlan && s(e.drawPlan.key) === 'custom' ? 'custom' : '', exc: s(q.exc), deposit: s(q.deposit), margin: s(q.margin), pay: q.pay")
once(QE, "    if (pr == null) { L.cost = 0; L.charge = 0; L.unpriced = true; return L; }\n    L.unitPrice = pr; L.charge = pr; L.cost = ms ?",
         "    if (pr == null) { L.cost = 0; L.charge = 0; if (lump) L.incl = true; else L.unpriced = true; return L; }   /* incl: in the one price */\n    L.unitPrice = pr; L.charge = pr; L.cost = ms ?")
once(QE, "  var lines = []; secs.forEach(function(x, i){\n    /* patch QELINES", "  var lump = lumpOf(st), lines = []; secs.forEach(function(x, i){\n    /* patch QELINES")
once(QE, "    return L; })());\n  });\n  var total = r2(lines.reduce(",
"""    return L; })());
  });
  if (lump) { var rest = r2(lump - lines.reduce(function(a, l){ return a + num(l.charge); }, 0)); if (Math.abs(rest) > 0.004) lines.push({ id: 'QLT-' + Date.now().toString(36), desc: 'Price for the whole job', cat: 'Whole job', qty: 1, unit: 'LS', type: 'sub', mult: '1', quickOne: true, unitPrice: rest, charge: rest, cost: ms ? Math.round(rest / (1 + rate) * 10000) / 10000 : rest }); }
  var total = r2(lines.reduce(""")
once(QE, "sections: secs, exc: s(st.exc), deposit: s(st.deposit),", "sections: secs, total: s(st.total), exc: s(st.exc), deposit: s(st.deposit),")
once(QE, "    var mi = st.sections.reduce(function(a, x){ return a + (x.own ? 0 : secSum(st, x).miss); }, 0); if (mi)",
         "    var one = lumpOf(st); if (one && r2(one - secsSum(st.sections)) < 0) return 'The one price is less than the trade prices added up. Fix one of them first.';\n    var mi = one ? 0 : st.sections.reduce(function(a, x){ return a + (x.own ? 0 : secSum(st, x).miss); }, 0); if (mi)")
once(QE, "    if (st.sections.some(function(x){ return priceOf(x) == null; })) return 'Add a price first — every trade needs its price before it goes out.';",
         "    if (!one && st.sections.some(function(x){ return priceOf(x) == null; })) return 'Add a price first — each trade\\'s price, or one price for the whole job.';")
once(QE, "style=\"margin-top:12px\">＋ Add a trade section</button>' +",
"""style="margin-top:12px">＋ Add a trade section</button>' +
    '<div class="sec" data-qe-one><div class="pr" style="margin-top:0"><b>One price for the whole job</b><input data-qe-f="total" inputmode="decimal" aria-label="One price for the whole job" placeholder="' + onePh(st) + '" value="' + esc(onePh(st) === '$ type it' ? st.total : '') + '"></div></div>' +""")
once(QE, "function totTxt(st){", """function onePh(st){ var L = arr(st.sections); return L.length && L.every(function(x){ return priceOf(x) != null; }) ? '$' + fmt(secsSum(L)) + ' (trades)' : '$ type it'; }
function totTxt(st){""")
once(QE, "  var g = o.querySelector('[data-qe-total]'); if (g) g.textContent = totTxt(st); qSchedFollow();",
         "  var on = o.querySelector('[data-qe-f=\"total\"]'); if (on && on !== D.activeElement) { on.placeholder = onePh(st); on.value = on.placeholder === '$ type it' ? s(st.total) : ''; }\n  var g = o.querySelector('[data-qe-total]'); if (g) g.textContent = totTxt(st); qSchedFollow();")
once(QE, "  else if (t.getAttribute('data-qe-f') === 'margin') { st.margin = s(t.value); sums(); }",
         "  else if (t.getAttribute('data-qe-f') === 'margin') { st.margin = s(t.value); sums(); }\n  else if (t.getAttribute('data-qe-f') === 'total') { st.total = s(t.value); sums(); }")

# ── 2. the paper ──
once(QE, "' - ' + (p == null ? '$__________' : '$' + fmt(p)) + '</span></div>'", "(p == null ? '' : ' - $' + fmt(p)) + '</span></div>'")
once(QE, "  if (blank) h = h.replace(/<div class=\"total\"", "  if (blank && !lumpOf(Q)) h = h.replace(/<div class=\"total\"")
EXC = """      + (excList.length ? '<h2>Project Exclusions</h2><ul class="notes small">'+excList.map(function(t){ return '<li>'+esc(t)+'</li>'; }).join('')+'</ul>' : '')\n"""
once(None, EXC, '')
once(None, """             +'<div class="trow">Total with contractors tax = $'+money(grand)+'</div>')
        : ms && _msx.inLines ? ('<div class="trow inc">Includes the Mississippi contractor\\u2019s tax (3.5%): $'+money(_msx.included)+'</div>') : '')
      + '</div>'
""", """             +'<div class="trow">Total with contractors tax = $'+money(grand)+'</div>')
        : ms && _msx.inLines ? ('<div class="trow inc">Includes the Mississippi contractor\\u2019s tax (3.5%): $'+money(_msx.included)+'</div>') : '')
      + '</div>'
      /* exclusions sit right under the amount (owner 12/23) */
""" + EXC)
once(PT, "  html = html.replace(/<h2>Exclusions:<\\/h2>\\s*<ul class=\"notes small\">[\\s\\S]*?<\\/ul>/, excl.length ?",
"""  /* one list of exclusions, under the amount: the job's own first, then the ticked ones that do not say the same thing */
  var up = /<h2>Project Exclusions<\\/h2><ul class="notes small">([\\s\\S]*?)<\\/ul>/.exec(html);
  if (up) {
    var flat = function(x){ return low(s(x).replace(/<[^>]*>/g, ' ').replace(/&#39;|&rsquo;|’/g, "'").replace(/&amp;/g, '&')).replace(/[^a-z0-9]+/g, ' ').trim(); }, have = {};
    up[1].split(/<\\/li>/).forEach(function(x){ var k = flat(x); if (k) have[k] = 1; });
    var more = excl.filter(function(x){ return !have[flat(x.text)]; });
    html = html.replace(up[0], function(){ return '<h2>Project Exclusions</h2><ul class="notes small" data-gc-pt-excl="1">' + up[1] + ul(more) + '</ul>'; }); excl = [];
  }
  html = html.replace(/<h2>Exclusions:<\\/h2>\\s*<ul class="notes small">[\\s\\S]*?<\\/ul>/, excl.length ?""")
once(PT, "unpriced: l.unpriced === true || /^❓/.test(s(l.desc)) };", "unpriced: l.unpriced === true || /^❓/.test(s(l.desc)), incl: l.incl === true };")
once(PT, "  if (x.unpriced) return x.desc;", "  if (x.unpriced || x.incl) return x.desc;")

# ── reading our own proposal ──
once(EA, "    var ex = /^(exclusions?|not included|excludes?|excluded)\\b", "    if (/^(notes|terms( (and|&) conditions)?|payment (terms|schedule)|acceptance|signatures?)\\s*:?$/i.test(L)) { inExc = false; stop = true; return; }\n    var ex = /^(?:project\\s+)?(exclusions?|not included|excludes?|excluded)\\b")
once(EA, "    if (ex) { inExc = true;", "    if (ex) { stop = false; inExc = true;")
once(EA, "{ total = r2(PRICE_RX.exec(L)[1]); return; }", "{ total = r2(PRICE_RX.exec(L)[1]); return; }\n    if (stop) return;")
once(EA, "exc = [], inExc = false, total = null;", "exc = [], inExc = false, stop = false, total = null;")
once(EA, "    return ask(body).then(function(r){\n", "    return ask(body).then(function(r){\n      if (r) r.words = text;\n")
once(EA, "      if (lc && lc.state === 'ok') { lc.serverWhy", "      if (lc && lc.state === 'ok') { lc.words = text; lc.serverWhy")
once(EA, "function apply(rd, src){\n  var QE = Q(), st = QE && QE.cur ? QE.cur() : null; if (!st || !rd || rd.state !== 'ok') return false;\n  S.last = rd;\n  st.sections = rd.sections.map(function(sec){ return { trade: secName(sec), price: '',",
"""/* our own proposal (its letterhead or its own words) — a quote written TO GrayCo is not one */
function ownPaper(words, name){
  var w = s(words); if (/total amount of this proposal is/i.test(w) || /grayco[^\\n]{0,40}\\bwill furnish\\b/i.test(w) || /^grayco\\b.*\\bproposal/i.test(s(name))) return true;
  var L = w.split('\\n').map(s).filter(Boolean).slice(0, 5), i = -1; L.forEach(function(x, k){ if (i < 0 && /\\bgrayco (construction|mitigation|environmental)/i.test(x)) i = k; });
  var to = /\\b(to|attn|attention|for|customer|client|sold|ship|prepared for|submitted to)\\b\\s*:?/i; return i >= 0 && !to.test(L[i].split(/grayco/i)[0]) && !(i > 0 && to.test(L[i - 1]));
}
function totalIn(rd){ var w = s(rd.words) || s(rd.sourceText); if (rd.theirTotal > 0) return r2(rd.theirTotal); var T = Q() && Q().totals ? Q().totals(w) : []; return T.length === 1 ? r2(T[0].v) : 0; }
function useTotal(){ var QE = Q(), st = QE && QE.cur ? QE.cur() : null; if (!st || !st.review || !(st.review.theirTotal > 0)) return; st.total = String(st.review.theirTotal); st.review.own = true; st.dirty = true; QE.repaint(); QE.status('One price for the whole job: ' + money(st.review.theirTotal) + ' ✓', 'ok'); }
function apply(rd, src){
  var QE = Q(), st = QE && QE.cur ? QE.cur() : null; if (!st || !rd || rd.state !== 'ok') return false;
  S.last = rd;
  var own = ownPaper(s(rd.words) || s(rd.sourceText), S.file && S.file.name), tot = totalIn(rd), pr = rd.sections.map(function(x){ return own && x.price > 0 ? r2(x.price) : 0; }), prSum = r2(pr.reduce(function(a, b){ return a + b; }, 0));
  if (tot && prSum > tot + 0.01) { pr = pr.map(function(){ return 0; }); prSum = 0; }   /* the trade prices do not fit the total: the total is the price */
  rd.theirTotal = tot || null; st.total = own && tot && !(pr.length && pr.every(Boolean) && Math.abs(prSum - tot) < 0.02) ? String(tot) : ''; if (st.total && pr.length && pr.every(Boolean)) pr = pr.map(function(){ return 0; });
  st.sections = rd.sections.map(function(sec, si){ return { trade: secName(sec), price: pr[si] ? String(pr[si]) : '', own: !!pr[si],""")
once(EA, "st.exc = [s(st.exc)].concat(rd.exclusions).filter(Boolean).join('\\n');", "st.exc = s(st.exc).split('\\n').concat(rd.exclusions).map(s).filter(function(x, i, L){ return x && L.map(low).indexOf(low(x)) === i; }).join('\\n');")
once(EA, "reader: rd.reader || 'server', theirTotal: rd.theirTotal || null,", "reader: rd.reader || 'server', theirTotal: rd.theirTotal || null, own: own,")
once(EA, "  QE.status('Read ✓ — a draft in our template. Check", "  if (own && QE.total && QE.total() > 0) QE.status('Read ✓ — our proposal, total ' + money(QE.total()) + '. Check the lines, then 📄 Make proposal.', 'ok');\n  else QE.status('Read ✓ — a draft in our template. Check")
once(EA, "function tag(si, li, l){\n  var x = l && l.x; if (!x) return '';", "function oneOn(){ var QE = Q(); return !!(QE && QE.lump && QE.lump() > 0); }\nfunction tag(si, li, l){\n  var x = l && l.x; if (!x || oneOn()) return '';")
once(EA, "  var k = known(sec); if (!k.any) return '';", "  var k = known(sec); if (!k.any || oneOn()) return '';")
once(EA, "(r.flagged ? ', ' + esc(r.flagged + ' flagged for review') : ', every line has a known price') + (r.sub ?", "(oneOn() ? '' : r.flagged ? ', ' + esc(r.flagged + ' flagged for review') : ', every line has a known price') + (r.sub && !oneOn() ?")
once(EA, "    (r.theirTotal ? '<div class=\"m\" data-ea-their>Their total: ' + esc(money(r.theirTotal)) + ' — reference only, never on our paper.</div>' : '') +",
         "    (r.theirTotal ? r.own ? '<div class=\"m\" data-ea-own>Our price on it: <b>' + esc(money(r.theirTotal)) + '</b></div>' : '<div class=\"m\" data-ea-their>Their total: ' + esc(money(r.theirTotal)) + ' — reference only, never on our paper. <button type=\"button\" class=\"ea-use\" data-ea=\"usetotal\">Use it as our price</button></div>' : '') +")
once(EA, "  if (a === 'useprice') { usePrice(k); return; }", "  if (a === 'useprice') { usePrice(k); return; }\n  if (a === 'usetotal') { useTotal(); return; }")
once(EA, "price: price, matches: matches,", "price: price, ownPaper: ownPaper, useTotal: useTotal, matches: matches,")
once(QE, "starters: starters, html: html, inject: inject,", "starters: starters, html: html, inject: inject, totals: qqTotals, lump: function(){ return S.cur ? lumpOf(S.cur) : 0; }, total: function(){ return S.cur ? qTotal(S.cur) : 0; },")

# ── 3. type on the proposal itself ──
PV = open(os.path.join(ROOT, 'tools/oneprice_paper.js'), encoding='utf-8').read().strip() + '\n'
once(QE, "function preview(){\n  var st = S.cur; if (!st) return;\n  var why = ready(false, true)", PV + "function preview(){\n  var st = S.cur; if (!st) return;\n  var why = ready(false, true)")
once(QE, "<button type=\"button\" data-pv=\"word\">⬇ Word (.doc)</button></div><iframe", "<button type=\"button\" data-pv=\"word\">⬇ Word (.doc)</button><span class=\"pvh\" data-pv-msg role=\"status\">Click any words or prices to change them. It saves by itself.</span></div><iframe")
once(QE, "  var fr = o.querySelector('iframe'); fr.srcdoc = h; S.lastHtml = h;", "  var fr = o.querySelector('iframe'); fr.onload = function(){ try { pvWire(o, fr); } catch (x) { warn(x); } }; fr.srcdoc = h; S.lastHtml = h; S.pvEst = e;")
once(QE, "    if (a === 'x') { o.remove(); return; }\n    if (a === 'print') { try { fr.contentWindow.focus(); fr.contentWindow.print(); }", "    if (o.__pvBusy || o.__pvDirty) { (o.__pvBusy || pvRedraw(o, fr)).then(function(){ b.click(); }); return; }   /* what was typed on the paper first */\n    h = S.lastHtml || h;\n    if (a === 'x') { o.remove(); if (S.cur) paint(); return; }\n    if (a === 'print') { try { fr.contentWindow.focus(); fr.contentWindow.print(); }")
once(QE, "    '#gc-qe-pv iframe{flex:1 1 auto;", "    '#gc-qe-pv .pvh{flex:1 1 220px;font-size:14px;color:#4b5563}' +\n    '#gc-qe-pv iframe{flex:1 1 auto;")
once(QE, "  pt.add = arr(pt.add).filter(function(x){ return s(x.id) !== 'qe_dep'; });",
"""  pt.add = arr(pt.add).filter(function(x){ return s(x.id) !== 'qe_dep'; });
  if (st.pt) { pt._fe = Object.assign({}, pt._fe, st.pt._fe); pt.add = pt.add.filter(function(x){ return !st.pt.add.some(function(y){ return y.id === x.id; }); }).concat(clone(st.pt.add)); }   /* notes / exclusions typed on the paper */""")

# ── 4. the draw schedule: type your own % ──
for f in (PC,):
    once(f, "mark: 'Milestone (staff mark it)'", "mark: 'Milestone / % of the job'")
    once(f, "var FAMILY = { dep5050: 'res', c1040: 'com' };", "var FAMILY = { dep5050: 'res', c1040: 'com', custom: 'cus' };   /* custom: a person's own percents */")
once(PY, "function startRows(key, tplKey, ctx){\n  ctx = ctx || {}; var fam = K.familyOf(key); if (!fam) return null;",
"""/* a person's own schedule starts from what is on the paper now, as plain percents */
function customRows(plan){
  var L = arr(plan && plan.rows), D0 = arr(plan && plan.draws), out = [];
  if (L.length && L.every(function(r){ return r.type === 'pct'; })) out = L.map(function(r){ return { id: r.id, name: r.site ? 'the start of work' : r.name, when: r.when, atPct: r.atPct, type: 'pct', v: r.v, dep: r.dep, net: r.net }; });
  else if (!L.length && D0.length && D0.every(function(d){ return num(d.pct) > 0 && /^(signing|pct50|complete|finished|punch|ncdep)$/.test(s(d.ms)); })) out = D0.map(function(d, i){ var w = /signing|ncdep/.test(d.ms) ? 'signing' : d.ms === 'finished' ? 'final' : d.ms === 'punch' ? 'punch' : 'mark'; return { id: 'd' + (i + 1), name: w === 'signing' ? 'signing' : d.ms === 'pct50' ? '50% complete' : d.ms === 'complete' ? '100% complete' : 'completion', when: w, atPct: d.ms === 'pct50' ? 50 : d.ms === 'complete' ? 100 : 0, type: 'pct', v: d.pct, dep: w === 'signing' }; });
  return K.clean(out.length ? out : [{ id: 'd1', name: 'signing', when: 'signing', type: 'pct', v: 10, dep: true }, { id: 'd2', name: '50% complete', when: 'mark', atPct: 50, type: 'pct', v: 40 }, { id: 'd3', name: 'completion', when: 'final', type: 'pct', v: 50 }]);
}
function startRows(key, tplKey, ctx){
  ctx = ctx || {}; var fam = K.familyOf(key); if (!fam) return null;
  if (fam === 'cus') return customRows(null);""")
once(PY, "function defaultRows(key, tplKey){\n  var fam = K.familyOf(key); if (!fam) return null;", "function defaultRows(key, tplKey){\n  var fam = K.familyOf(key); if (!fam) return null; if (fam === 'cus') return customRows(null);")
once(PY, "  if (kind === 'ins' || kind === 'com' || !(num(total) >= BIG)) return '';", "  if (kind === 'ins' || kind === 'com' || kind === 'cus' || !(num(total) >= BIG)) return '';   /* cus: a person typed this schedule on purpose */")
once(PY, "function sumHtml(c){ return c.ok ? (c.total > 0 ? '✓ Adds up to ' + money(c.total) : '') : c.why; }",
         "function allPct(c){ return c.rows.length > 0 && c.rows.every(function(r){ return r.type === 'pct'; }); }\nfunction sumHtml(c){ return c.ok ? (c.total > 0 ? '✓ Adds up to ' + money(c.total) + (allPct(c) ? ' (100%)' : '') : '') : c.why + (allPct(c) && Math.abs(c.pctSum - 100) > 0.004 ? ' ' + pTxt(c.pctSum) + ' so far — ' + pTxt(Math.abs(100 - c.pctSum)) + (c.pctSum < 100 ? ' to go.' : ' too much.') : ''); }")
once(PY, "opt(k, K.WHEN[k], r.when); }).join('') + '</select>' +",
         "opt(k, K.WHEN[k], r.when); }).join('') + '</select>' +\n      (r.when === 'mark' ? '<label class=\"psat\">when the job is <input data-ps-f=\"at\" data-i=\"' + i + '\" inputmode=\"numeric\" placeholder=\"—\" aria-label=\"Job percent for payment ' + (i + 1) + '\" value=\"' + esc(r.atPct || '') + '\">% done</label>' : '') +")
once(PY, "    '.gcps .pswarn{margin-top:6px;", "    '.gcps .psat{display:flex!important;flex:1 1 100%;align-items:center;gap:6px;margin:0!important;font-size:13px;font-weight:600!important;color:#374151}.gcps .psat input{width:64px!important;flex:0 0 64px!important}' +\n    '.gcps .pswarn{margin-top:6px;")
once(PY, "  if (f === 'name') r.name = s(v).slice(0, 120);",
"""  if (f === 'name') r.name = s(v).slice(0, 120);
  else if (f === 'at') { var at = Math.max(0, Math.min(100, Math.round(num(v)))); if (at) r.atPct = at; else delete r.atPct; if (!s(r.name) || /^\\d+% complete$/i.test(r.name)) r.name = at ? at + '% complete' : ''; }""")
once(PY, "  var f = t.getAttribute('data-ps-f'); if (f !== 'name' && f !== 'v') return;", "  var f = t.getAttribute('data-ps-f'); if (f !== 'name' && f !== 'v' && f !== 'at') return;")
once(PY, "  H.set(editRow(H, +t.getAttribute('data-i'), f, t.value), true); refresh(el, H);",
         "  H.set(editRow(H, +t.getAttribute('data-i'), f, t.value), true); refresh(el, H);\n  if (f === 'at') { var ar = K.clean(H.plan().rows)[+t.getAttribute('data-i')], an = el.querySelector('[data-ps-f=\"name\"][data-i=\"' + t.getAttribute('data-i') + '\"]'); if (an && ar) an.value = ar.name; }")
once(PY, "f === 'credit' ? t.checked : t.value), f === 'name' || f === 'v');\n  if (f === 'name' || f === 'v') refresh(el, H);", "f === 'credit' ? t.checked : t.value), f === 'name' || f === 'v' || f === 'at');\n  if (f === 'name' || f === 'v' || f === 'at') refresh(el, H);")
once(PY, "rows.splice(lastFinal, 0, { id: '', name: '', when: 'mark', type: 'pct', v: 0 });", "rows.splice(lastFinal, 0, { id: '', name: '', when: 'mark', type: 'pct', v: p.key === 'custom' && rows.every(function(x){ return x.type === 'pct'; }) ? r2(Math.max(0, 100 - rows.reduce(function(a, x){ return a + x.v; }, 0))) : 0 });")
once(PY, "  editorHtml: editorHtml, host: host,", "  customRows: customRows, editorHtml: editorHtml, host: host,")
once(PT, "ins: 'Insurance — deductible, then as the carrier pays' };", "ins: 'Insurance — deductible, then as the carrier pays', custom: '✏ Custom — type your own %' };")
once(PT, "    kP = insKindPT(e, p, st) ? 'ins' :", "    kP = key === 'custom' ? 'cus' : insKindPT(e, p, st) ? 'ins' :")
once(PT, "label: own ? 'Custom — ' + PLANS[key] : PLANS[key],", "label: key === 'custom' ? 'Custom draw schedule' : own ? 'Custom — ' + PLANS[key] : PLANS[key],")
once(PT, "  if (st && t.id === 'ej-pt-draw') { st.draw = { key: s(t.value), _fe: true, by: 'person', at: nowIso() }; paint(); return; }",
         "  if (st && t.id === 'ej-pt-draw') { var was = state(builderEst()).plan; st.draw = { key: s(t.value), _fe: true, by: 'person', at: nowIso() }; if (st.draw.key === 'custom' && W._gcPayTerms) st.draw.rows = W._gcPayTerms.customRows(was); paint(); return; }")
once(PT, "total: S2.plan.total, tplKey: S2.key }) :", "total: S2.plan.total, tplKey: S2.key, kind: S2.plan.kindP }) :")
once(QE, "  if (rows && st.sched) rows = st.sched;", "  if (rows && st.sched) rows = st.sched;\n  if (st.schedKey === 'custom' && W._gcPayTerms) { key = 'custom'; kind = 'cus'; rows = st.sched || W._gcPayTerms.customRows(null); start = W._gcPayTerms.customRows(null); }")
once(QE, "return sh ? '<div data-qe-sched>' + sh + '</div>' :", "return sh ? '<label for=\"gc-qe-sk\">Draw schedule</label><select id=\"gc-qe-sk\" data-qe-f=\"skey\">' + opt('', 'Our usual schedule for this job', st.schedKey || '') + opt('custom', '✏ Custom — type your own %', st.schedKey || '') + '</select><div data-qe-sched>' + sh + '</div>' :")
once(QE, "  var f = t.getAttribute('data-qe-f');\n  if (f === 'job') {", "  var f = t.getAttribute('data-qe-f');\n  if (f === 'skey') { var qp0 = qPlan(); st.schedKey = s(t.value) === 'custom' ? 'custom' : ''; st.sched = st.schedKey ? W._gcPayTerms.customRows(qp0) : null; touch(); paint(); return; }\n  if (f === 'job') {")

# + New Project: the same schedule, made with the job
once(None, "_gcFI0=window.__GcFI||(", "_gcND0=" + open(os.path.join(ROOT, 'tools/oneprice_newjob.js'), encoding='utf-8').read().strip() + "_gcFI0=window.__GcFI||(")
once(None, 'const j=$t("PRJ"),kt=new Set(Wt.map(Pt=>Pt.autoPO).filter(Boolean)),qe=ad(kt);var _addedByAdmin=(sr.role',
     'try{var _ndw=window._gcPayTerms&&window._gcPayTerms.newJobWhy?window._gcPayTerms.newJobWhy(y):"";if(_ndw){se(_ndw);return}}catch(_nd){}const j=$t("PRJ"),kt=new Set(Wt.map(Pt=>Pt.autoPO).filter(Boolean)),qe=ad(kt);var _addedByAdmin=(sr.role')
once(None, 'try{if(window._gcAD)window._gcAD.formSaved("form:new",_np)}catch(_ade){}Wn(Pt=>[...Pt,_np]);', 'try{if(window._gcAD)window._gcAD.formSaved("form:new",_np)}catch(_ade){}try{if(window._gcPayTerms)window._gcPayTerms.newJob(_np)}catch(_nd){}Wn(Pt=>[...Pt,_np]);')
once(PY, "/* Save in the builder: blocked", """/* patch ONEPRICE: a job made with its own schedule (+ New Project → Custom): the same plan a won estimate leaves on its job */
function newRows(y){ return y && y._cdm === 'custom' ? K.clean((W.__gcNJ && W.__gcNJ.rows) || y._cds || customRows(null)) : null; }
function newJobWhy(y){ var R = newRows(y); if (!R) return ''; var c = K.calc(R, num(y.contract) || 100); return c.ok ? '' : 'Draw schedule: ' + sumHtml(c); }
function newJob(p){
  var R = newRows(p); delete p._cdm; delete p._cds; if (!R) return p;
  var T = num(p.contract), at = nowIso(); p.drawMode = 'plan'; p.drawSchedule = '';
  p.drawPlan = { key: 'custom', label: 'Custom draw schedule', total: T, rows: R, v: 2, _fe: true, _jobFe: true, by: 'person', from: '', at: at, editedBy: myName(), editedAt: at };
  p.drawPlan.draws = P().drawsOf('custom', T, p, R); return p;
}
/* Save in the builder: blocked""")
once(PY, "host: host, builderBlock: builderBlock,", "host: host, newJob: newJob, newJobWhy: newJobWhy, builderBlock: builderBlock,")
once(PT, "rows = W._gcPayTerms.finalOnDone(rows, kP !== 'com' && ", "rows = W._gcPayTerms.finalOnDone(rows, kP !== 'com' && kP !== 'cus' && ")
once(QE, "rows = W._gcPayTerms.finalOnDone(rows, kind !== 'com' && ", "rows = W._gcPayTerms.finalOnDone(rows, kind !== 'com' && kind !== 'cus' && ")
once(QE, '+ \'</div><div class="pz">\' +', '+ (dk ? \'\' : \'</div><div class="pz">\') + /* patch ONEPRICE: on a computer the exclusions and the payment sit under the price, as on the paper */')
once(PY, "'.gcps .psr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;align-items:center;padding:7px 0;border-top:1px solid #e7e5e4}' +", "'.gcps .psr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;align-items:center;padding:10px 0!important;border-top:1px solid #e7e5e4}.gcps .psacts{padding:4px 0 10px!important}.gcps .psacts .bt{padding:8px 14px!important}.gcps [data-ps-sum]{padding:7px 10px!important}.gcps .pstx{padding-top:8px!important}' +")
NJ = open(os.path.join(ROOT, 'tools/oneprice_newjob_anchor.txt'), encoding='utf-8').read().split('\n=====\n')
once(None, NJ[0].strip('\n'), NJ[1].strip('\n'))

open(p, 'w', encoding='utf-8').write(t)
if os.path.abspath(p) == os.path.join(ROOT, 'index.html'):
    for f, c in copies.items(): open(os.path.join(ROOT, f), 'w', encoding='utf-8').write(c)
print('ONEPRICE: patched')
