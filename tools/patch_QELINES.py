#!/usr/bin/env python3
"""QELINES (owner 12/22): "I need estimates to be less buttons and the actual estimate builder can be the basic template one we have in app
mode too by line items and makes a template and also make that nice proposal with click of a button" + "save, edit and do estimates easier
and keep my database pricing: every time I enter a new product or labor it keeps the price for future bidding" + "we don't remember bid
item pricing, we only remember line item pricing".
  1. tools/quickest_tail.js: line items (type, qty, unit, our price), type-ahead from the price list, a margin, the trade's price adds up by
     itself, saved prices kept in the price list, a page on a computer, ⭐ Save this as a template, 📄 Make proposal.
  2. tools/estany.js: a saved template keeps each line's type and unit (never a price).
  3. PBEST: _gcPBEST.addRates(list) — new / changed Rate Book rows, saved the way a typed price is.
  4. The Estimates tab: ＋ New estimate = the simple builder everywhere; 📋 Templates; ⋯ More has the full builder; a row = Edit, PDF, ⋯.
Idempotent."""
import os, sys
here = os.path.dirname(os.path.abspath(__file__)); p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
rd = lambda f: open(f, encoding='utf-8', newline='').read()
t = rd(p); n = 0; miss = []
def block(head, f):
    global t, n
    b = rd(os.path.join(here, f)).strip(); i = t.find(head); e = t.find('</script>', i)
    if i < 0: sys.exit('QELINES: %s not found' % head)
    i += len(head)
    if t[i:e].strip() != b: t = t[:i] + '\n' + b + '\n' + t[e:]; n += 1
block('<script id="gc-patch-quickest">', 'quickest_tail.js'); block('<script id="gc-patch-estany">', 'estany.js')
ADD = """/* patch QELINES: material / labor / equipment lines a person priced on an estimate — a new row, or the row's new price */
PB.addRates = function(rows){
  rows = arr(rows).filter(function(x){ return s(x.desc) && +x.cost > 0 && isFinite(+x.cost) && /^(material|labor|equipment)$/.test(s(x.type)); }); if (!rows.length) return Promise.resolve({ ok: true, n: 0 });
  return editRates(function(list){
    rows.forEach(function(x){
      var k = rbKey(x), row = list.filter(function(r){ return r && rbKey(r) === k; })[0], at = nowIso();
      if (!row) { row = { id: 'qe' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), desc: s(x.desc), unit: s(x.unit) || 'EA', cat: s(x.cat) || 'General', type: s(x.type), notes: '', createdAt: at }; list.unshift(row); }
      row.cost = +x.cost; row.date = at.slice(0, 10); row.updatedAt = at; row.priceBy = meName(); row.priceFrom = 'Estimate (typed by a person)';
    });
    return { ok: true, n: rows.length };
  });
};
"""
ANC = "PB.setPrice = function(m){\n"
def rep(src, a, b):
    if b in src: return src, 0
    c = src.count(a)
    if c != 1: miss.append('%d of: %s' % (c, a[:120])); return src, 0
    return src.replace(a, b), 1
if 'PB.addRates = ' in t:
    i = t.find('/* patch QELINES: material / labor'); j = t.find(ANC, i)
    if t[i:j] != ADD: t = t[:i] + ADD + t[j:]; n += 1
else: t, c = rep(t, ANC, ADD + ANC); n += c
pb = os.path.join(here, 'patch_PBEST.block.js'); q = rd(pb)
if 'PB.addRates = ' not in q:
    q, c = rep(q, ANC, ADD + ANC)
    if c: open(pb, 'w', encoding='utf-8', newline='').write(q)
QB = '<button type="button" class="tpl" data-l="quick" title="The basic form: template, lines, prices, save">⚡ Quick estimate</button>'
R = [
 (QB + '<button type="button" class="tpl" data-l="tpl"', '<button type="button" class="tpl" data-l="tpl" data-qelines="1"'),
 ("function openEst(id){\n  id = s(id); if (!id) return;\n  flush(); goTab(); intent();",
  "function openEst(id, o){\n  id = s(id); if (!id) return;\n  try { var QE = W._gcQuickEst, qe = crmList().filter(function(e){ return e && e.id === id; })[0]; if (qe && qe.quick && QE && !(o && o.full) && (QE.want() || QE.desk()) && QE.fits(qe) && !esIs(qe)) { flush(); QE.open({ pid: s(qe.pid), leadId: s(qe.leadId), estId: id }); return; } } catch (e) { warn(e); }   /* patch QELINES: the form that made it */\n  flush(); goTab(); intent();"),
 ("if (W._gcQuickEst && W._gcQuickEst.want()) { W._gcQuickEst.open(lid ?", "if (W._gcQuickEst && !ctx.full && (W._gcQuickEst.want() || W._gcQuickEst.desk())) { flush(); W._gcQuickEst.open(lid ?"),
 ("  menuEl(anchor, [\n    ['⧉ Copy from a similar job'", "  menuEl(anchor, [\n    ['🧮 Full estimate builder', function(){ newEst('', { full: true }); }, 'calculators, plans, material list, sub list'],   /* patch QELINES */\n    ['⧉ Copy from a similar job'"),
 ("  open: openEst, newEst: newEst, list: allEsts,", "  open: openEst, newEst: newEst, list: allEsts, repaintList: function(){ M.listSig = ''; renderList(true); },   /* patch QELINES */"),
 ("if (e.quick && W._gcQuickEst && W._gcQuickEst.want()) {", "if (e.quick && W._gcQuickEst && (W._gcQuickEst.want() || W._gcQuickEst.desk()) && W._gcQuickEst.fits(e)) {   /* patch QELINES */"),
 ("'#gc-est3-rows .ac button.o{background:#241968;color:#fff;border-color:#241968}',", "'#gc-est3-rows .ac{flex-wrap:nowrap}#gc-est3-rows .ac button{min-height:34px;height:34px!important;padding:0 11px!important;border-color:#d5dbe5}#gc-est3-rows .ac button.del,#gc-est3-rows .ac button[data-ac=job]{display:none}#gc-est3-list .hd .new,#gc-est3-list .hd .tpl,#gc-est3-list .hd .mor{min-height:36px;height:36px;padding:0 14px;border-radius:8px;font:700 13px Inter,Arial,sans-serif;border:1px solid #d5dbe5;color:#1e293b;background:#fff}#gc-est3-list .hd .new{background:#2563eb;border-color:#2563eb;color:#fff}#gc-est3-list .chips button.on{background:#e2e8f0!important;color:#0f172a!important;border-color:#94a3b8!important}',   /* patch QELINES */"),
 ("        (w.p ? '<button type=\"button\" data-ac=\"job\"", "        (w.p || canDel(e) ? '<button type=\"button\" data-pgm=\"erow\" aria-haspopup=\"menu\" title=\"More for this estimate\" aria-label=\"More for this estimate\">⋯</button>' : '') +   /* patch QELINES */\n        (w.p ? '<button type=\"button\" data-ac=\"job\""),
]
R += [('W._gcEST3.newEst(pid); } catch (x) { warn(x); } return; }', 'W._gcEST3.newEst(pid, { full: !(W._gcQuickEst && W._gcQuickEst.want()) }); } catch (x) { warn(x); } return; }   /* patch QELINES: the roof lines go into the full builder */'),
 ("if (a === 'new') newEst(); else if (a === 'send') send();", "if (a === 'new') newEst('', { full: true }); else if (a === 'send') send();")]   # buttons that fill the full builder stay with it
R += [("    if (pid) { M.sess.pid = s(pid);", "    if (pid) { if (!M.sess) newSess(''); M.sess.pid = s(pid);")]   # a full estimate started from a job before the tab was ever open: no session yet, so the name / address stayed empty
for a, b in R: t, c = rep(t, a, b); n += c
if miss: sys.exit('QELINES:\n' + '\n'.join(miss))
if n: open(p, 'w', encoding='utf-8', newline='').write(t)
print('QELINES patched (%d)' % n if n else 'QELINES already patched')
