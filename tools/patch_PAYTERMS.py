#!/usr/bin/env python3
"""patch PAYTERMS (owner 12/9) — the payment schedule on every proposal flows to the job, its invoices, the portal and the cash forecast.

  "Proposal template all require 100 deposit / 50/50 as default pay. PMs can change the proposals for that and that should transfer to the
  CRM in other places and how we invoice etc." · "$100 deposit, 50% at an agreed-upon halfway mark and 50% at final is default for
  residential. 10/40/40/10 is default for commercial." · commercial: 10% deposit at signing; 40% at 50% complete; 40% at substantial
  completion (before the punch list); the final 10% due Net 30 after completion.

  Files:
    netlify/functions/_lib/payterms.js — the math (rows, the $100 credited against the first 50%, must add to 100%, change orders move the
                                         remaining rows, the customer's "what is due next"); the same file in the CRM page and the portal server
    tools/payterms_tail.js             — the CRM: the editor (builder + phone Quick estimate + job), Save blocked until it adds up, the job's
                                         💵 Payment schedule card + "Next payment" tile, ✓ Mark reached → invoice draft, the deposit draft once
                                         the job is won (⏸ data-entry mode / the 🤖 auto-draw switch respected; nothing is sent), the cash forecast
  Edits (each anchor exactly once; a re-run prints "already patched"):
    index.html + tools/propterms.js  — defaults (planAuto; the old one kept as planAutoV1), the row plans in drawsOf / planOf / drawLine /
                                       scheduleHtml (the plain sentence on the paper) / reached (staff mark) / makeDrawInvoice (Net 30 after
                                       completion; a person's ✓ is not held by the auto switch) / drawsDue (the contract wins: pay apps,
                                       retainage) / jobHook (the rows become the job's milestones; an invoiced plan is never re-drawn) / the
                                       builder panel / onSave
    index.html + tools/quickest_tail.js — the Quick estimate's Payment section: the schedule editor instead of the lone deposit box
    index.html                       — <script id="gc-patch-payterms"> (the core + the tail) after QUICKEST's; doSave / doSaveAndProposal
                                       blocked by an unbalanced schedule; 🏦 Cash "Draws not billed yet" from the schedule rows
    portal.html, netlify/functions/portal.js — 💵 Payment schedule card on Payments (what is due next)

  python3 tools/patch_PAYTERMS.py
Marker: <script id="gc-patch-payterms">
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
P = os.path.join(ROOT, 'index.html')
SRC = {'propterms.js': os.path.join(HERE, 'propterms.js'), 'quickest_tail.js': os.path.join(HERE, 'quickest_tail.js')}
MARK = '<script id="gc-patch-payterms">'
TAG = 'patch PAYTERMS'
E = []   # (source file or None, old, new)
def ed(src, old, new): E.append((src, old, new))

PT = 'propterms.js'
# ── defaults ──
ed(PT, """function planAuto(kind, cust, total, key){
  if (kind === 'insurance') return 'ins';""",
"""/* patch PAYTERMS (owner 12/9): "Proposal template all require 100 deposit / 50/50 as default pay" — residential (homes, roofing for a home,
   insurance, paint / drywall, service): $100 deposit at signing, 50% at the agreed halfway mark (less the $100), 50% at final; commercial
   (owner-direct, GC, a GC's sub, new construction / build-out): 10% deposit / 40% at 50% complete / 40% at substantial completion / 10% Net
   30 after completion. Mitigation keeps its $100 + the approved balance. Every other plan stays a PM's pick. The 12/4 version: planAutoV1. */
function planAuto(kind, cust, total, key){
  if (kind === 'mitigation') return 'mit';
  if (key === COMGC || key === COM || kind === 'commercial' || kind === 'newcon' || cust === 'gc' || (kind === 'roofing' && cust === 'commercial')) return 'c1040';
  return 'dep5050';
}
function planAutoV1(kind, cust, total, key){   /* archived (owner 12/4) — not used since patch PAYTERMS */
  if (kind === 'insurance') return 'ins';""")
# ── the row plans ──
ed(PT, """function drawsOf(key, total, p){
  total = r2(total); var out = [];""",
"""function drawsOf(key, total, p, rowsIn){
  total = r2(total); var out = [];
  var RW = null; try { if (W._gcPayTerms && W._gcPayTerms.familyOf(key)) RW = rowsIn && rowsIn.length ? rowsIn : (p && p.drawPlan && p.drawPlan.key === key && Array.isArray(p.drawPlan.rows) && p.drawPlan.rows.length ? p.drawPlan.rows : null); } catch (x) {}   /* patch PAYTERMS: the schedule's rows (a job made before keeps its old draws) */
  if (RW) out = W._gcPayTerms.draws(RW, total, rowsIn ? null : p);""")
ed(PT, """  if (key === 'c1040') pcts([[10, 'signing', '10% deposit'],""",
"""  if (RW) { /* patch PAYTERMS */ }
  else if (key === 'c1040') pcts([[10, 'signing', '10% deposit'],""")
ed(PT, """  var key = dp && dp._fe && PLANS[dp.key] ? dp.key : planAuto(st.kind, st.cust, total, st.key);
  return { key: key, label: PLANS[key], person: !!(dp && dp._fe && PLANS[dp.key]), total: r2(total), draws: drawsOf(key, total, p) };""",
"""  var key = dp && dp._fe && PLANS[dp.key] ? dp.key : planAuto(st.kind, st.cust, total, st.key);
  var rows = null, own = false; try { if (W._gcPayTerms && W._gcPayTerms.familyOf(key)) { own = !!(dp && dp._fe && dp.key === key && Array.isArray(dp.rows) && dp.rows.length); rows = own ? W._gcPayTerms.clean(dp.rows) : W._gcPayTerms.defaultRows(key, st.key); } } catch (x) {}   /* patch PAYTERMS: the template's default, or the PM's own rows */
  return { key: key, label: own ? 'Custom — ' + PLANS[key] : PLANS[key], person: !!(dp && dp._fe && PLANS[dp.key]), total: r2(total), draws: drawsOf(key, total, p, rows), rows: rows };""")
ed(PT, """function drawLine(d){
  if (d.ms === 'ncdep')""",
"""function drawLine(d){
  if (d.row && W._gcPayTerms) return W._gcPayTerms.line(d) + '.';   /* patch PAYTERMS */
  if (d.ms === 'ncdep')""")
ed(PT, """function scheduleHtml(plan){
""",
"""function scheduleHtml(plan){
  if (plan.rows && W._gcPayTerms) return '<h2 data-gc-pt-draws="' + esc(plan.key) + '">Payment schedule</h2><div class="small" data-gc-pt-paysched="1">' + esc(W._gcPayTerms.text(W._gcPayTerms.calc(plan.rows, plan.total))) + '</div>';   /* patch PAYTERMS: the schedule, plainly */
""")
ed(PT, """function reached(d, p, pct){
""",
"""function reached(d, p, pct){
  var rcd = p && p.drawPlan && p.drawPlan.reached; if (rcd && rcd[d.id]) return true;   /* patch PAYTERMS: staff marked it reached */
  if (d.row && d.ms === 'mark') return d.atPct > 0 && pct >= d.atPct;
""")
ed(PT, """  var dp = p && p.drawPlan; if (!dp || !PLANS[dp.key]) return [];
  var done = invoicedIds(p.id), ds = drawsOf(dp.key, baseOf(p), p);""",
"""  var dp = p && p.drawPlan; if (!dp || !PLANS[dp.key]) return [];
  try { if (W._gcPayTerms && W._gcPayTerms.contractWins(p)) return []; } catch (x) {}   /* patch PAYTERMS: pay applications / retainage — the contract wins */
  var done = invoicedIds(p.id), ds = drawsOf(dp.key, baseOf(p), p);""")
ed(PT, """  if (!(W._gcAutoGate ? W._gcAutoGate('progress_autodraw', 1, [s(p.name || p.id)]) : true)) return null;   /* the owner's 🤖 switch: OFF → held, no draft */""",
"""  if (why !== 'milestone' && !(W._gcAutoGate ? W._gcAutoGate('progress_autodraw', 1, [s(p.name || p.id)]) : true)) return null;   /* the owner's 🤖 switch: OFF → held, no draft (patch PAYTERMS: a person's ✓ Mark reached is not automation) */""")
ed(PT, """  var parts = due.map(function(d){ return /^insp:/.test(s(d.ms))""",
"""  var parts = due.map(function(d){ return d.row && W._gcPayTerms ? W._gcPayTerms.short(d) : /^insp:/.test(s(d.ms))""")
ed(PT, """      if (fin) return ret ? s(p._punchClearedAt || today).slice(0, 10) : today;""",
"""      var nr = due.filter(function(d){ return d.row && d.net > 0; })[0]; if (nr) return plus(s(p.completionDate || p.completedAt || p.completedDate || today).slice(0, 10), nr.net);   /* patch PAYTERMS: commercial's final 10% — Net 30 after completion */
      if (fin) return ret ? s(p._punchClearedAt || today).slice(0, 10) : today;""")
# ── the job made from the proposal ──
ed(PT, """      p.drawPlan = { key: pl.key, label: pl.label, total: pl.total, draws: pl.draws, _fe: pl.person, from: s(est.id), at: now }; p.drawMode = pl.key === 'ins' ? 'insurance' : 'plan';""",
"""      p.drawPlan = { key: pl.key, label: pl.label, total: pl.total, draws: pl.draws, _fe: pl.person, from: s(est.id), at: now }; p.drawMode = pl.key === 'ins' ? 'insurance' : 'plan';
      if (pl.rows) { p.drawPlan.rows = JSON.parse(JSON.stringify(pl.rows)); p.drawPlan.v = 2; }   /* patch PAYTERMS: the proposal's rows are the job's billing milestones */""")
ed(PT, """    else if (p.drawPlan && s(p.drawPlan.from) === s(est.id) && !p.drawPlan._jobFe) { var pl2 = state(Object.assign({}, est, { pid: p.id })).plan; if (pl2.key !== p.drawPlan.key || pl2.total !== p.drawPlan.total) { p.drawPlan = Object.assign({}, p.drawPlan, { key: pl2.key, label: pl2.label, total: pl2.total, draws: pl2.draws, _fe: pl2.person, at: now });""",
"""    else if (p.drawPlan && s(p.drawPlan.from) === s(est.id) && !p.drawPlan._jobFe && !Object.keys(invoicedIds(p.id)).length) { var pl2 = state(Object.assign({}, est, { pid: p.id })).plan; if (pl2.key !== p.drawPlan.key || pl2.total !== p.drawPlan.total || JSON.stringify(pl2.rows || null) !== JSON.stringify(p.drawPlan.rows || null)) { p.drawPlan = Object.assign({}, p.drawPlan, { key: pl2.key, label: pl2.label, total: pl2.total, draws: pl2.draws, _fe: pl2.person, at: now, rows: pl2.rows ? JSON.parse(JSON.stringify(pl2.rows)) : undefined });   /* patch PAYTERMS: an invoiced plan is never re-drawn */""")
ed(PT, """    if (isNew && kindOf(p, est) === 'insurance') { p.drawMode = 'insurance';""",
"""    if (isNew && kindOf(p, est) === 'insurance' && p.drawPlan && p.drawPlan.key === 'ins') { /* patch PAYTERMS: only when the proposal's plan is "as the carrier pays" */ p.drawMode = 'insurance';""")
# ── the builder panel ──
ed(PT, """    '<div class="sec" style="font-weight:500">' + S2.plan.draws.map(function(d){ return esc(drawLine(d)); }).join('<br>') + '</div>' +""",
"""    (S2.plan.rows && W._gcPayTerms ? W._gcPayTerms.editorHtml('builder', { key: S2.plan.key, rows: S2.plan.rows, total: S2.plan.total, tplKey: S2.key }) : '<div class="sec" style="font-weight:500">' + S2.plan.draws.map(function(d){ return esc(drawLine(d)); }).join('<br>') + '</div>') +   /* patch PAYTERMS: the schedule editor */""")
ed(PT, """    else { est.drawPlan = { key: state(est).plan.key, _fe: false, by: 'default' }; }""",
"""    else { var plD = state(est).plan; est.drawPlan = { key: plD.key, _fe: false, by: 'default' }; if (plD.rows) est.drawPlan.rows = JSON.parse(JSON.stringify(plD.rows)); }   /* patch PAYTERMS: the template's rows travel with the estimate */""")

# ── the phone's Quick estimate ──
QE = 'quickest_tail.js'
ed(QE, """    sections: stx.sections.map(secOf), exc: '', deposit: '', pay: null, editing: {} };""",
"""    sections: stx.sections.map(secOf), exc: '', deposit: '', pay: null, editing: {}, sched: null };   /* patch PAYTERMS: sched null = the template's default schedule */""")
ed(QE, """    exc: s(q.exc), deposit: s(q.deposit), pay: q.pay || payStart(s(e.pid), s(e.proposalTemplate)), editing: {} };
}""",
"""    exc: s(q.exc), deposit: s(q.deposit), pay: q.pay || payStart(s(e.pid), s(e.proposalTemplate)), editing: {},
    sched: e.drawPlan && e.drawPlan._fe && Array.isArray(e.drawPlan.rows) && e.drawPlan.rows.length ? clone(e.drawPlan.rows) : null };   /* patch PAYTERMS */
}
/* patch PAYTERMS: the payment schedule — the template's default for this paper / job (PROPTERMS' plan), or the person's own rows */
function qTotal(st){ return r2(st.sections.reduce(function(a, x){ var p = priceOf(x); return a + (p || 0); }, 0)); }
function qPlan(){
  var st = S.cur, total = qTotal(st), key = 'dep5050', rows = null, p = proj(st.pid);
  try { var pl = W._gcPropTerms.state({ id: st.id || 'quick', pid: st.pid, proposalTemplate: st.paper || 'std', client: s(st.overview.to), jobType: s(p && (p.type || p.jobType)), lines: [], totalCharge: total }).plan; key = pl.key; rows = pl.rows || null; } catch (e) { warn(e); }
  if (rows && st.sched) rows = st.sched;
  return { key: key, rows: rows, total: total, tplKey: st.paper };
}
function qHost(){ if (W._gcPayTerms) W._gcPayTerms.host('quick', { plan: qPlan, set: function(rows){ if (S.cur) { S.cur.sched = rows; touch(); } }, repaint: function(){ paint(); } }); }
function qSchedHtml(){ if (!W._gcPayTerms) return ''; qHost(); var qp = qPlan(); return qp.rows ? W._gcPayTerms.editorHtml('quick', qp) : ''; }
function qSchedWhy(){ if (!W._gcPayTerms) return ''; var qp = qPlan(); if (!qp.rows) return ''; var c = W._gcPayTerms.calc(qp.rows, qp.total); return c.ok ? '' : 'Payment schedule: ' + c.why; }""")
ed(QE, """      '<label for="gc-qe-dep">Deposit due at signing ($, optional)</label><input id="gc-qe-dep" data-qe-f="deposit" inputmode="decimal" placeholder="$ (leave empty for none)" value="' + esc(st.deposit) + '"></div>' +""",
"""      (function(){ var sh = qSchedHtml(); return sh ? '<div data-qe-sched>' + sh + '</div>' : '<label for="gc-qe-dep">Deposit due at signing ($, optional)</label><input id="gc-qe-dep" data-qe-f="deposit" inputmode="decimal" placeholder="$ (leave empty for none)" value="' + esc(st.deposit) + '">'; })() + '</div>' +   /* patch PAYTERMS: the schedule editor */""")
ed(QE, """  var dep = num(st.deposit); if (dep > 0) pt.add.push({ id: 'qe_dep', sect: 'note', text: 'Deposit due at signing: $' + fmt(dep) + '.' });""",
"""  var qp = W._gcPayTerms ? qPlan() : null;   /* patch PAYTERMS: the schedule prints the deposit itself */
  var dep = num(st.deposit); if (dep > 0 && !(qp && qp.rows)) pt.add.push({ id: 'qe_dep', sect: 'note', text: 'Deposit due at signing: $' + fmt(dep) + '.' });""")
ed(QE, """    proposalTemplate: st.paper || 'std', payTerms: payTerms, propTerms: pt,""",
"""    proposalTemplate: st.paper || 'std', payTerms: payTerms, propTerms: pt,
    drawPlan: qp && qp.rows ? { key: qp.key, rows: clone(qp.rows), _fe: !!st.sched, by: st.sched ? 'person' : 'default', at: at } : (prev && prev.drawPlan) || null,   /* patch PAYTERMS */""")
ed(QE, """  if (forSend) {
    if (st.sections.some(function(x){ return priceOf(x) == null; }))""",
"""  var qsw = qSchedWhy(); if (qsw) return qsw;   /* patch PAYTERMS: never saved unless it adds up to 100% */
  if (forSend) {
    if (st.sections.some(function(x){ return priceOf(x) == null; }))""")

# ── index.html only ──
ed(None, """function doSave(update){
  closeModal('save-modal');saveSlotState();""",
"""function doSave(update){
  closeModal('save-modal');saveSlotState();
  if(window._gcPayTerms&&window._gcPayTerms.builderBlock&&window._gcPayTerms.builderBlock()){ return false; }   /* patch PAYTERMS: the payment schedule must add up to 100% */""")
ed(None, """    doSave(update);   // saves to all stores + shows the "Saved to CRM (N)" confirmation""",
"""    if(window._gcPayTerms&&window._gcPayTerms.builderBlock&&window._gcPayTerms.builderBlock()) return;   /* patch PAYTERMS */
    doSave(update);   // saves to all stores + shows the "Saved to CRM (N)" confirmation""")
ed(None, """      var parts = s(p.drawSchedule).split('/').map(num).filter(function(x){ return x > 0; }); if (parts.length < 2) return;""",
"""      try { var fcPT = W._gcPayTerms && W._gcPayTerms.forecast ? W._gcPayTerms.forecast(p) : null; if (fcPT) { if (fcPT.amt > 0.005) draws.push({ a: jobName(p.id), b: fcPT.text, amt: fcPT.amt, pid: p.id }); return; } } catch (ePT) {}   /* patch PAYTERMS: the job's schedule rows */
      var parts = s(p.drawSchedule).split('/').map(num).filter(function(x){ return x > 0; }); if (parts.length < 2) return;""")

# ── the portal (own files) ──
PJ = os.path.join(ROOT, 'netlify', 'functions', 'portal.js')
PH = os.path.join(ROOT, 'portal.html')
EP = []   # (path, old, new)
EP.append((PJ, """  const due = money(invOut.reduce(function(t, x){ return t + x.balance; }, 0));
""",
"""  const due = money(invOut.reduce(function(t, x){ return t + x.balance; }, 0));
  const paySched = paySchedView(p, invoices, cos);   /* patch PAYTERMS */
"""))
EP.append((PJ, """      finalInvoice: invOut.filter(function(x){ return x.isFinal; }).slice(-1)[0] || null },""",
"""      finalInvoice: invOut.filter(function(x){ return x.isFinal; }).slice(-1)[0] || null, schedule: paySched || undefined },   /* patch PAYTERMS: the payment schedule — what is due next */"""))
EP.append((PJ, """function invFinal(r){""",
"""/* patch PAYTERMS (owner 12/9): the job's payment schedule from its signed proposal (the same math as the CRM — _lib/payterms.js): each payment,
   its state from the invoices the customer can see (never a draft), what is due next; approved change orders move the remaining payments.
   A contract billed by pay applications (G702) or retainage: not shown (the contract wins). */
function paySchedView(p, invoices, cos){
  try {
    const PT = require('./_lib/payterms.js'), dp = p && p.drawPlan;
    if (!dp || !PT.familyOf(dp.key)) return null;
    if (arr(p.payApps).some(function(a){ return a && !a.removed; }) || arr(p.sov).length || num(p.retainagePct) > 0 || num(p.retainage) > 0) return null;
    const rows = Array.isArray(dp.rows) && dp.rows.length ? dp.rows : (dp.key === 'c1040' ? PT.defaults('com') : null); if (!rows) return null;
    const base = num(p.contract) || num(p.contractAmt) || num(p.contractAmount) || num(dp.total); if (!(base > 0)) return null;
    const coSum = arr(cos).reduce(function(t, c){ return t + num(c.amt != null ? c.amt : (c.amount != null ? c.amount : c.total)); }, 0);
    const coBilled = arr(invoices).filter(function(r){ return s(r.drawType) === 'change_order'; }).reduce(function(t, r){ return t + invAmount(r); }, 0);
    const ids = function(r){ return Array.isArray(r.drawIds) ? r.drawIds.map(s).filter(Boolean) : []; };   /* this file's arr() keeps objects only */
    const vis = arr(invoices).filter(function(r){ return ids(r).length; }).map(function(r){ return { drawIds: ids(r), drawLines: arr(r.drawLines).map(function(l){ return { id: s(l && l.id), amt: num(l && l.amt) }; }), amt: invAmount(r), balance: invBalance(r), due: ymd(r.dueDate || r.due), number: invNumber(r) }; });
    const v = PT.custView(rows, base, vis, money(base + coSum - coBilled)); if (!v) return null;
    return { total: v.total, text: clip(v.text, 900), next: v.next ? { id: clip(v.next.id, 20), label: clip(v.next.label, 200), short: clip(v.next.short, 160), amount: money(v.next.amount), state: v.next.state, due: v.next.due, number: v.next.number } : null,
      rows: v.rows.slice(0, 20).map(function(r){ return { id: clip(r.id, 20), label: clip(r.label, 200), short: clip(r.short, 160), amount: money(r.amount), state: r.state, due: r.due, number: r.number }; }) };
  } catch (e) { return null; }
}
function invFinal(r){"""))
EP.append((PH, """function pay(){
  if (V.insurance)""",
"""/* patch PAYTERMS (owner 12/9): the payment schedule from the signed proposal — what is due next, then each payment */
var PS_PILL = { paid: 'ok', due: 'due', next: 'now', later: 'skip' };
function payTermsCard(sc){
  var nx = sc.next, es = LANG === 'es';
  return h('section', { class: 'card', id: 'gcPaySched', 'data-ps-portal': '1' }, [h('h2', { text: es ? '💵 Calendario de pagos' : '💵 Payment schedule' }),
    nx ? h('div', { class: 'how', 'data-ps-next': nx.id }, [h('b', { text: (nx.state === 'due' ? 'Due now: ' : 'Next payment: ') + usd(nx.amount) }),
      h('span', { text: ' — ' + nx.short + (nx.state === 'due' ? (nx.number ? ' · invoice ' + nx.number : '') + (nx.due ? ' · due ' + dt(nx.due) : '') : ' · we send the invoice when it is reached') })])
      : h('div', { class: 'muted', 'data-ps-next': '', text: 'Every payment on the schedule is made — thank you!' })]
    .concat((sc.rows || []).map(function(r){ return h('div', { class: 'line', 'data-ps-row': r.id }, [h('span', { text: r.label }), h('span', { class: 'pill ' + (PS_PILL[r.state] || 'skip'), text: r.state === 'paid' ? 'Paid' : r.state === 'due' ? 'Invoiced' : r.state === 'next' ? 'Next' : 'Later' })]); })));
}
function pay(){
  if (V.insurance)"""))
EP.append((PH, """  var fi = m.finalInvoice;
""",
"""  if (m.schedule && (m.schedule.rows || []).length) out.push(payTermsCard(m.schedule));   /* patch PAYTERMS */
  var fi = m.finalInvoice;
"""))


def apply(t, edits, label):
    done = 0
    for src, old, new in edits:
        if new in t:
            continue
        mark = [ln for ln in new.split('\n') if TAG in ln and ln not in old and len(ln) > 60]
        if mark and mark[0] in t:
            continue
        n = t.count(old)
        assert n == 1, 'PAYTERMS anchor found %d times in %s: %r' % (n, label, old[:100])
        t = t.replace(old, new); done += 1
    return t, done


core = open(os.path.join(ROOT, 'netlify', 'functions', '_lib', 'payterms.js'), encoding='utf-8').read().rstrip('\n')
tail = open(os.path.join(HERE, 'payterms_tail.js'), encoding='utf-8').read().rstrip('\n')
for x in (core, tail):
    assert '</script' not in x.lower(), 'no </script> inside the patch'

t = open(P, encoding='utf-8').read()
n_all = 0
block = MARK + '\n(function(){ var module = { exports: {} };\n' + core + '\nwindow._gcPayTermsCore = module.exports; })();\n' + tail + '\n</script>'
if MARK in t:   # the block is there: brought up to date with the source files (a re-run with no change prints "already patched")
    a = t.index(MARK); b = t.index('\n</script>', a) + len('\n</script>')
    if t[a:b] != block:
        t = t[:a] + block + t[b:]; n_all += 1
else:
    OPEN = '<script id="gc-patch-quickest">'
    assert t.count(OPEN) == 1, ('QUICKEST script', t.count(OPEN))
    a = t.index(OPEN); b = t.index('\n</script>', a) + len('\n</script>')
    t = t[:b] + '\n' + block + t[b:]; n_all += 1
t, n = apply(t, E, 'index.html'); n_all += n
if n_all:
    open(P, 'w', encoding='utf-8').write(t); print('PAYTERMS: index.html — %d edits applied' % n_all)
else:
    print('PAYTERMS: index.html already patched')
for fn, path in SRC.items():
    mine = [x for x in E if x[0] == fn]
    s0 = open(path, encoding='utf-8').read()
    s1, k = apply(s0, mine, fn)
    if k: open(path, 'w', encoding='utf-8').write(s1); print('PAYTERMS: %s — %d edits applied' % (fn, k))
    else: print('PAYTERMS: %s already patched' % fn)
for path in (PJ, PH):
    mine = [(None, o, nw) for (pp, o, nw) in EP if pp == path]
    s0 = open(path, encoding='utf-8').read()
    s1, k = apply(s0, mine, os.path.basename(path))
    if k: open(path, 'w', encoding='utf-8').write(s1); print('PAYTERMS: %s — %d edits applied' % (os.path.basename(path), k))
    else: print('PAYTERMS: %s already patched' % os.path.basename(path))
