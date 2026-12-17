#!/usr/bin/env python3
"""patch PAYTERMS2 (owner 12/17) — pay on completion with 15 / 30 days, each PM's own default, and the progress drag → the customer portal.

  "Invoicing can show in portal if it goes from 0-100 — sometimes some PMs don't have draw schedules, so that stuff can work in the portals
  still with or without draw schedules. Have a button on the estimate, in the app view when making it, to click Pay on completion with 15 and
  30 day. 15 is default unless the PM changes his default." · "Dragging progress does make invoices in portal if there's a schedule, or if
  it's pay on completion and it's dragged to 100%."

  Files:
    tools/payterms2_tail.js  — <script id="gc-patch-payterms2"> after PAYTERMS': the drag rule (window._gcPayTerms2.core, pure), the person /
                               role check, the invoice with visibleAt = now + 2 min and ↩ Undo, 💵 Default payment terms (⚙ Settings + ⚙ My
                               default in the estimate; an admin picks any staff member)
  Edits (each anchor exactly once; a re-run prints "already patched"):
    index.html (+ tools/propterms.js, tools/quickest_tail.js kept identical to their index.html blocks):
      · the slider's _gcSetProjectPct: a person's drag goes to the drag rule; its pop-ups (and _gcBillDraw's) are notes
      · PROPTERMS: the builder's "📅 Draw schedule | ✅ Pay on completion" + "Due in 15 | 30 days"; a new estimate starts from the PM's
        default; the default record keeps terms + due days (prefFor / savePrefFor for an admin); the proposal sentence; a pay-on-completion
        invoice is "Final invoice", due completion + 15 / 30 days; the plan's own pct hook stands down for a person's drag
      · QUICKEST (the phone): the same control, saved to the estimate (drawPlan oncomp, payTerms net15 / net30)
      · AUT3 ensureDraws('pct') stands down for a person's drag; the 🤖 "Progress-slider auto-draw" switch ON by default (owner 12/17)
    netlify/functions/_lib/automations.js — the same switch ON by default
    netlify/functions/_lib/srvjobs.js     — the server's progress_autodraw sweep makes nothing (the drag bills; the server never sweeps jobs)
    onesource-core.js                     — a customer invoice with visibleAt in the future is not the customer's yet (portal, e-mail cards)
    stagesync.js                          — no 1-day grace for a move the drag rule bills (its 2-minute Undo replaces it)
    portal.html                           — the Final invoice card says when it is due

  python3 tools/patch_PAYTERMS2.py
Marker: <script id="gc-patch-payterms2">
"""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
P = os.path.join(ROOT, 'index.html')
MARK = '<script id="gc-patch-payterms2">'
TAG = 'patch PAYTERMS2'
E = []   # (old, new) in index.html
def ed(old, new): E.append((old, new))
X = []   # (path, old, new) in other files
def ex(path, old, new): X.append((os.path.join(ROOT, path), old, new))

# ── the slider (index.html) ──
ed("""  if(!due.length) return;
  if((window._gcInvLink&&window._gcInvLink.isPastJob&&window._gcInvLink.isPastJob(proj))) return;""",
"""  if(window._gcPayTerms2 && window._gcPayTerms2.drag && window._gcPayTerms2.drag(proj, pct)) return;   /* patch PAYTERMS2: a person's drag — the drag rule bills it (customer portal in 2 min, Undo) */
  if(!due.length) return;
  if((window._gcInvLink&&window._gcInvLink.isPastJob&&window._gcInvLink.isPastJob(proj))) return;""")
ed("""// Button in the draw table: bill this specific draw now.
window._gcBillDraw = function(pid, drawNum){""",
"""// Button in the draw table: bill this specific draw now.
window._gcPT2Note = window._gcPT2Note || function(m){ try { if (window._gcStageNote && window._gcStageNote.alert) return window._gcStageNote.alert(m); if (typeof window._gcToast === 'function') return window._gcToast(m); } catch (e) {} try { console.log('[GC] ' + m); } catch (e) {} };   /* patch PAYTERMS2: notes, never a pop-up */
window._gcBillDraw = function(pid, drawNum){""")
# ── AUT3 ──
ed("""  if (why === 'pct' && !(window._gcAutoGate ? window._gcAutoGate('progress_autodraw', 1, [s(p.name || pid)]) : false)) return null;   /* patch AUTOPANEL2: OFF → held, no draw */""",
"""  if (why === 'pct' && W._gcPayTerms2 && W._gcPayTerms2.owns(p)) return null;   /* patch PAYTERMS2: a person's drag is billed by the drag rule (once) */
  if (why === 'pct' && !(window._gcAutoGate ? window._gcAutoGate('progress_autodraw', 1, [s(p.name || pid)]) : false)) return null;   /* patch AUTOPANEL2: OFF → held, no draw */""")
# ── the switch: ON by default ──
SW_OLD = """  ['progress_autodraw', 'rec', 'C', 0, 0, 'page', 'Progress-slider auto-draw', 'Dragging progress past a draw milestone makes a draw invoice.'],"""
SW_NEW = """  ['progress_autodraw', 'rec', 'C', 0, 1, 'page', 'Progress-slider auto-draw', 'A person dragging a job\\'s progress past a draw milestone makes that draw\\'s invoice (several at once: one invoice). Pay on completion or no schedule: only 100% makes the final invoice, due on completion + the job\\'s 15 / 30 days. It reaches the customer portal 2 minutes later (Undo until then). No e-mail or text; a past job and automatic % changes are never billed this way.'],   /* patch PAYTERMS2 (owner 12/17): ON by default */"""
ed(SW_OLD, SW_NEW)
ex('netlify/functions/_lib/automations.js', SW_OLD, SW_NEW)

# ── PROPTERMS (index.html block; tools/propterms.js copied from it) ──
ed("""function canPref(){ if (!meEmail()) return false; if (isAdmin()) return true; var r = ''; try { r = T() && T().roleOf ? T().roleOf(meUser() || {}) : ''; } catch (x) {} return ['owner', 'admin', 'estimator', 'office', 'pm'].indexOf(r) >= 0; }
function prefOk(v){ if (!v || typeof v !== 'object') return null; var k = s(v.pay); if (!(payKey(k) || (k === 'custom' && num(v.days) >= 0))) return null; return { pay: k, days: k === 'custom' ? Math.max(0, Math.round(num(v.days))) : payKey(k)[2], final: v.final === 'completion' ? 'completion' : '', at: s(v.at) }; }""",
"""function canPref(){ if (!meEmail()) return false; if (isAdmin()) return true; var r = ''; try { r = T() && T().roleOf ? T().roleOf(meUser() || {}) : ''; } catch (x) {} return ['owner', 'admin', 'estimator', 'office', 'pm', 'apm'].indexOf(r) >= 0 || /project manager|\\bapm\\b|assistant p|estimat/i.test(s((meUser() || {}).role)); }   /* patch PAYTERMS2: + APMs */
/* patch PAYTERMS2 (owner 12/17): the record also keeps the person's terms (draw | oncomp = pay on completion) and due days (15 | 30, default 15) */
function prefOk(v){ if (!v || typeof v !== 'object') return null; var k = s(v.pay), tm = v.terms === 'oncomp' ? 'oncomp' : (v.terms === 'draw' ? 'draw' : ''), du = num(v.due) === 30 ? 30 : 15; if (tm === 'oncomp') k = 'net' + du;
  var okP = !!(payKey(k) || (k === 'custom' && num(v.days) >= 0)); if (!okP && !tm) return null;
  return { pay: okP ? k : '', days: !okP ? 0 : k === 'custom' ? Math.max(0, Math.round(num(v.days))) : payKey(k)[2], final: tm === 'oncomp' || v.final === 'completion' ? 'completion' : '', terms: tm, due: du, at: s(v.at), by: s(v.by) }; }
function prefFor(email){ email = low(email); if (!email) return Promise.resolve(null); return kvRead(PREF + email).then(function(v){ return prefOk(v); }, function(){ return null; }); }   /* patch PAYTERMS2 */
function savePrefFor(email, v){ email = low(email); if (!email) return Promise.resolve(false); if (email === meEmail()) return savePref(v); var p = prefOk(v); if (!p || !isAdmin()) return Promise.resolve(false); p.at = nowIso(); p.by = meEmail(); return kvWrite(PREF + email, p); }   /* patch PAYTERMS2: an admin sets any staff member's default */""")
ed("""function prefLabel(p){ return p ? payLabel(p.pay, p.days) + (p.final === 'completion' ? ' · final payment on completion' : '') : ''; }
function prefPay(p){ return p ? { key: p.pay, days: p.days, final: p.final, _fe: true, by: 'mine', at: nowIso() } : null; }""",
"""function prefLabel(p){ if (!p) return ''; if (p.terms === 'oncomp') return '✅ Pay on completion — due in ' + (num(p.due) === 30 ? 30 : 15) + ' days'; return p.pay ? payLabel(p.pay, p.days) + (p.final === 'completion' ? ' · final payment on completion' : '') : '📅 Draw schedule (GrayCo terms)'; }   /* patch PAYTERMS2 */
function prefPay(p){ return p && p.pay ? { key: p.pay, days: p.days, final: p.final, mode: p.terms === 'oncomp' ? 'oncomp' : '', _fe: true, by: 'mine', at: nowIso() } : null; }   /* patch PAYTERMS2: a terms-only record keeps GrayCo's payment terms */""")
ed("""  if (st.plan && st.plan.key === 'oncomp') sentence = 'Payment due in full upon completion' + (d ? ' (' + P.label + ' from the completion invoice).' : '.');   /* patch GCDOCS-PAYC */""",
"""  if (st.plan && st.plan.key === 'oncomp') sentence = 'Payment due in full upon completion' + (d ? ' — due within ' + d + ' days of the completion invoice (' + P.label + ').' : '.');   /* patch GCDOCS-PAYC */   /* patch PAYTERMS2: 15 / 30 days */""")
ed("""    due: (function(){ var ds = drawsOf(p.drawPlan.key, baseOf(p), p),""",
"""    due: (function(){ if (p.drawPlan.key === 'oncomp') return plus(s(p.completionDate || p.completedAt || p.completedDate || today).slice(0, 10), n);   /* patch PAYTERMS2: pay on completion — completion + the job's 15 / 30 days */
      var ds = drawsOf(p.drawPlan.key, baseOf(p), p),""")
ed("""  var open = invsOf(p.id).filter(function(iv){ return iv && iv.createdBy === 'draw-plan'""",
"""  if (p.drawPlan.key === 'oncomp') { inv.drawType = 'Final (100%)'; inv.isFinal = true; inv.desc = 'Final invoice — payment in full on completion — ' + s(p.name); inv.terms = 'Net ' + n; }   /* patch PAYTERMS2: no "Draw" wording on a pay-on-completion invoice */
  var open = invsOf(p.id).filter(function(iv){ return iv && iv.createdBy === 'draw-plan'""")
ed("""    try { if (p && (p.drawMode === 'plan' || p.drawMode === 'insurance') && p.drawPlan) { var pct = Math.max(0, Math.min(100, Math.round(num(v))));""",
"""    try { if (p && (p.drawMode === 'plan' || p.drawMode === 'insurance') && p.drawPlan && !(W._gcPayTerms2 && W._gcPayTerms2.owns(p))) { var pct = Math.max(0, Math.min(100, Math.round(num(v))));   /* patch PAYTERMS2: a person's drag is billed once, by the drag rule */""")
ed("""  var mp = myPref(); if (st.fresh && !st.pay && !st.payPicked && mp) st.pay = prefPay(mp);   /* patch PROPFIX: their own default on a new proposal */""",
"""  var mp = myPref(); if (st.fresh && !st.pay && !st.payPicked && mp) st.pay = prefPay(mp);   /* patch PROPFIX: their own default on a new proposal */
  if (st.fresh && !st.payPicked && !st.draw && mp && mp.terms === 'oncomp' && canOnComp()) { var du0 = num(mp.due) === 30 ? 30 : 15; st.draw = { key: 'oncomp', _fe: true, by: 'mine', at: nowIso() }; st.pay = { key: 'net' + du0, days: du0, final: 'completion', mode: 'oncomp', _fe: true, by: 'mine', at: nowIso() }; }   /* patch PAYTERMS2: the PM's default is pay on completion */""")
ed("""    (canOnComp() ? '<div class="add" data-pt-oncomp-row style="align-items:center;flex-wrap:wrap"><button type="button" class="b" data-pt-oncomp aria-pressed="' + (S2.plan.key === 'oncomp') + '" style="' + (S2.plan.key === 'oncomp' ? 'background:#ecfdf5;border-color:#059669;color:#065f46' : '') + '">' + (S2.plan.key === 'oncomp' ? '✓ ' : '') + '💵 Pay on completion</button><span style="font-size:12px;color:#4b5563">' + (S2.plan.key === 'oncomp' ? 'Payment due in full upon completion — one final invoice, no draws, no retainage. Tap again to go back.' : 'One tap: payment in full when the job is complete (one final invoice).') + '</span></div>' : '') +   /* patch GCDOCS-PAYC */""",
"""    (canOnComp() ? '<div class="add" data-pt-oncomp-row style="display:block">' + (function(){ var oc = S2.plan.key === 'oncomp', du = num(P.days) === 30 ? 30 : 15;   /* patch PAYTERMS2 (owner 12/17): Draw schedule | Pay on completion, due in 15 | 30 days */
      return '<div class="gcpt2-terms" role="group" aria-label="Payment terms"><button type="button" data-pt-terms="draw" aria-pressed="' + !oc + '">📅 Draw schedule</button><button type="button" data-pt-terms="oncomp" aria-pressed="' + oc + '">✅ Pay on completion</button></div>' +
        (oc ? '<div class="gcpt2-due" role="group" aria-label="Due in"><span>Due in:</span><button type="button" data-pt-due="15" aria-pressed="' + (du === 15) + '">15 days</button><button type="button" data-pt-due="30" aria-pressed="' + (du === 30) + '">30 days</button></div><div class="gcpt2-note" data-pt2-ocnote>Payment in full when the job is complete — one final invoice, due ' + du + ' days after completion. No draws, no retainage.</div>' : '') +
        '<button type="button" class="gcpt2-my" data-pt2-open>⚙ My default payment terms</button>'; })() + '</div>' : '') +   /* patch GCDOCS-PAYC */""")
ed("""  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pt-add],[data-pt-rules],[data-pt-mydef],[data-pt-oncomp]') : null; if (!b) return;""",
"""  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pt-add],[data-pt-rules],[data-pt-mydef],[data-pt-oncomp],[data-pt-terms],[data-pt-due]') : null; if (!b) return;
  if (b.hasAttribute('data-pt-terms') || b.hasAttribute('data-pt-due')) { ev.preventDefault(); var s9 = slotState(); if (!s9 || !canOnComp()) return; var cur9 = state(builderEst()), oc9 = b.hasAttribute('data-pt-due') || b.getAttribute('data-pt-terms') === 'oncomp', mp9 = myPref();   /* patch PAYTERMS2 */
    if (!oc9) { s9.draw = null; s9.pay = mp9 && mp9.pay && mp9.terms !== 'oncomp' ? prefPay(mp9) : null; s9.payPicked = true; }
    else { var du9 = b.hasAttribute('data-pt-due') ? (+b.getAttribute('data-pt-due') === 30 ? 30 : 15) : (cur9.plan.key === 'oncomp' ? (num(cur9.pay.days) === 30 ? 30 : 15) : (mp9 && num(mp9.due) === 30 ? 30 : 15));
      s9.draw = { key: 'oncomp', _fe: true, by: 'person', at: nowIso() }; s9.pay = { key: 'net' + du9, days: du9, final: 'completion', mode: 'oncomp', _fe: true, by: 'person', at: nowIso() }; s9.payPicked = true; }
    box0(); return; }""")
ed("""    b.disabled = true; savePref({ pay: cp.key, days: cp.days, final: cp.final })""",
"""    b.disabled = true; savePref({ pay: cp.key, days: cp.days, final: cp.final, terms: state(builderEst()).plan.key === 'oncomp' ? 'oncomp' : 'draw', due: num(cp.days) === 30 ? 30 : 15 /* patch PAYTERMS2 */ })""")
ed("""drawCfg: drawCfg, scanStopWork: scanStopWork,""",
"""drawCfg: drawCfg, canOnComp: canOnComp, prefFor: prefFor, savePrefFor: savePrefFor, prefOk: prefOk, prefLabel: prefLabel, /* patch PAYTERMS2 */ scanStopWork: scanStopWork,""")

# ── QUICKEST (the phone) ──
ed("""  try { var m = W._gcPropTerms && W._gcPropTerms.myPref ? W._gcPropTerms.myPref() : null; if (m && m.pay && m.pay !== 'custom') return""",
"""  try { var m = W._gcPropTerms && W._gcPropTerms.myPref ? W._gcPropTerms.myPref() : null; if (m && m.pay && m.pay !== 'custom' && m.terms !== 'oncomp' /* patch PAYTERMS2: a pay-on-completion default is not a draw's terms */) return""")
ed("""/* ── a scope line: text with "__" number blanks ── */""",
"""/* patch PAYTERMS2 (owner 12/17): "📅 Draw schedule | ✅ Pay on completion", due in 15 | 30 days (15 unless the PM's default says 30) */
function qCanOnComp(){ try { return !!(W._gcPropTerms && W._gcPropTerms.canOnComp && W._gcPropTerms.canOnComp()); } catch (e) { return false; } }
function qOnComp(st, due){ st.terms = 'oncomp'; st.due = num(due) === 30 ? 30 : 15; st.pay = { key: 'net' + st.due, days: st.due, final: 'completion', mode: 'oncomp' }; }
function qTermsStart(st){ var m = null; try { m = W._gcPropTerms.myPref(); } catch (e) {} st.due = m && num(m.due) === 30 ? 30 : 15; st.terms = 'draw'; if (m && m.terms === 'oncomp' && qCanOnComp()) qOnComp(st, st.due); }
function qTermsCtl(st){
  if (!qCanOnComp()) return '';
  var oc = st.terms === 'oncomp', du = num(st.due) === 30 ? 30 : 15;
  return '<div class="gcpt2-terms" data-qe-terms2 role="group" aria-label="Payment terms"><button type="button" data-qe="terms" data-v="draw" aria-pressed="' + !oc + '">📅 Draw schedule</button><button type="button" data-qe="terms" data-v="oncomp" aria-pressed="' + oc + '">✅ Pay on completion</button></div>' +
    (oc ? '<div class="gcpt2-due" role="group" aria-label="Due in"><span>Due in:</span><button type="button" data-qe="due" data-v="15" aria-pressed="' + (du === 15) + '">15 days</button><button type="button" data-qe="due" data-v="30" aria-pressed="' + (du === 30) + '">30 days</button></div>' +
      '<div class="gcpt2-note" data-qe-ocnote>Payment in full when the job is complete — one final invoice, due ' + du + ' days after completion. No draws, no retainage.</div>' : '') +
    '<button type="button" class="gcpt2-my" data-pt2-open>⚙ My default payment terms</button>';
}

/* ── a scope line: text with "__" number blanks ── */""")
ed("""  try { qCustPay(st); } catch (e) {}   /* patch ESTPAYFIX: commercial — the customer's terms on file (or Net 30) */""",
"""  try { qCustPay(st); } catch (e) {}   /* patch ESTPAYFIX: commercial — the customer's terms on file (or Net 30) */
  try { qTermsStart(st); } catch (e) {}   /* patch PAYTERMS2: the PM's default (pay on completion / draw schedule) */""")
ed("""    exc: s(q.exc), deposit: s(q.deposit), pay: q.pay || payStart(s(e.pid), s(e.proposalTemplate)), editing: {}, review:""",
"""    terms: e.drawPlan && s(e.drawPlan.key) === 'oncomp' ? 'oncomp' : 'draw', due: num(e.payTerms && e.payTerms.days) === 30 ? 30 : 15,   /* patch PAYTERMS2 */
    exc: s(q.exc), deposit: s(q.deposit), pay: q.pay || payStart(s(e.pid), s(e.proposalTemplate)), editing: {}, review:""")
ed("""function qPlan(){
  var st = S.cur, total = qTotal(st),""",
"""function qPlan(){
  if (S.cur && S.cur.terms === 'oncomp') return { key: 'oncomp', rows: null, total: qTotal(S.cur), tplKey: S.cur.paper, start: null, kind: '' };   /* patch PAYTERMS2: one final invoice, no schedule */
  var st = S.cur, total = qTotal(st),""")
ed("""    '<div class="sec"><div class="h">Payment</div><label for="gc-qe-pay">Payment terms</label>""",
"""    '<div class="sec"><div class="h">Payment</div>' + qTermsCtl(st) + (st.terms === 'oncomp' ? '' : '<label for="gc-qe-pay">Payment terms</label>' /* patch PAYTERMS2 */ + '""")
ed("""placeholder="$ (leave empty for none)" value="' + esc(st.deposit) + '">'; })() + '</div>' +   /* patch PAYTERMS: the schedule editor */""",
"""placeholder="$ (leave empty for none)" value="' + esc(st.deposit) + '">'; })()) + '</div>' +   /* patch PAYTERMS: the schedule editor */   /* patch PAYTERMS2: hidden with pay on completion */""")
ed("""  if (a === 'save') { save('draft'); return; }""",
"""  if (a === 'terms' || a === 'due') { var v9 = t.getAttribute('data-v');   /* patch PAYTERMS2 */
    if (a === 'terms' && v9 !== 'oncomp') { st.terms = 'draw'; st.pay = payStart(st.pid, st.paper); try { qCustPay(st); } catch (e) {} }
    else qOnComp(st, a === 'due' ? v9 : st.due);
    touch(); paint(); return; }
  if (a === 'save') { save('draft'); return; }""")
ed("""  var payTerms = { key: s(pay.key) || 'net30', days: num(pay.days), final: pay.final === 'completion' ? 'completion' : '', _fe: true, by: 'person', at: at, label: payLabel(pay.key, pay.days) };""",
"""  var payTerms = { key: s(pay.key) || 'net30', days: num(pay.days), final: pay.final === 'completion' ? 'completion' : '', _fe: true, by: 'person', at: at, label: payLabel(pay.key, pay.days) };
  if (st.terms === 'oncomp') { payTerms.final = 'completion'; payTerms.mode = 'oncomp'; }   /* patch PAYTERMS2 */""")
ed("""    drawPlan: qp && qp.rows ? {""",
"""    drawPlan: st.terms === 'oncomp' ? { key: 'oncomp', _fe: true, by: 'person', at: at /* patch PAYTERMS2 */ } : qp && qp.rows ? {""")

# ── other files ──
ex('netlify/functions/_lib/srvjobs.js', """  const data = ctx.data, L = ctx.L, key = 'progress_autodraw', out = { cards: 0 };""",
"""  const data = ctx.data, L = ctx.L, key = 'progress_autodraw', out = { cards: 0 };
  if (out) return Object.assign(out, { drag: true });   /* patch PAYTERMS2 (owner 12/17): a person's progress drag bills on the CRM page (the switch is ON by default now) — the server never sweeps every job */""")
ex('onesource-core.js', """  if (r._pmDenied === true || r.deleted === true) return false;
  return true;
}""",
"""  if (r._pmDenied === true || r.deleted === true) return false;
  if (r.visibleAt) { var va = Date.parse(r.visibleAt); if (isFinite(va) && va > Date.now()) return false; }   /* patch PAYTERMS2: a progress drag's invoice — the customer's 2 minutes after the tap (Undo until then) */
  return true;
}""")
ex('stagesync.js', """  var n = parseFloat(val); if (!p0 || !isFinite(n)) return null;
  var to = Math.max(0, Math.min(100, Math.round(n))), from = C.pctOf(p0);""",
"""  var n = parseFloat(val); if (!p0 || !isFinite(n)) return null;
  try { if (W._gcPayTerms2 && W._gcPayTerms2.owns(p0)) return null; } catch (e) {}   /* patch PAYTERMS2 (owner 12/17): a person's drag bills at once (the customer portal in 2 minutes, Undo) — no 1-day grace */
  var to = Math.max(0, Math.min(100, Math.round(n))), from = C.pctOf(p0);""")
ex('portal.html', """    fi ? h('div', { class: 'muted', text: (fi.number ? 'Invoice ' + fi.number + ' · ' : '') + dt(fi.date) + ' · ' + usd(fi.amount) }) : null,""",
"""    fi ? h('div', { class: 'muted', 'data-fi-line': '1', text: (fi.number ? 'Invoice ' + fi.number + ' · ' : '') + dt(fi.date) + ' · ' + usd(fi.amount) + (fi.due && fi.balance > 0 ? ' · due ' + dt(fi.due) : '') }) : null,   /* patch PAYTERMS2: when it is due */""")


def apply(t, edits, label):
    done = 0
    for old, new in edits:
        if new in t:
            continue
        mark = [ln for ln in new.split('\n') if TAG in ln and ln not in old and len(ln) > 60]
        if mark and mark[0] in t:
            continue
        n = t.count(old)
        assert n == 1, 'PAYTERMS2 anchor found %d times in %s: %r' % (n, label, old[:120])
        t = t.replace(old, new); done += 1
    return t, done


def block_of(t, open_tag):
    a = t.index(open_tag); a2 = a + len(open_tag) + 1; b = t.index('\n</script>', a)
    return t[a2:b]


tail = open(os.path.join(HERE, 'payterms2_tail.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in tail.lower(), 'no </script> inside the patch'
t = open(P, encoding='utf-8').read()
n_all = 0
block = MARK + '\n' + tail + '\n</script>'
if MARK in t:
    a = t.index(MARK); b = t.index('\n</script>', a) + len('\n</script>')
    if t[a:b] != block:
        t = t[:a] + block + t[b:]; n_all += 1
else:
    OPEN = '<script id="gc-patch-payterms">'
    assert t.count(OPEN) == 1, ('PAYTERMS script', t.count(OPEN))
    a = t.index(OPEN); b = t.index('\n</script>', a) + len('\n</script>')
    t = t[:b] + '\n' + block + t[b:]; n_all += 1
t, n = apply(t, E, 'index.html'); n_all += n
# the slider's pop-ups → notes (window._gcBillDraw … the end of window._gcSetProjectPct)
a = t.index('window._gcBillDraw = function(pid, drawNum){'); b = t.index('// ── ACCOUNTS: who we bill', a)
seg = t[a:b]; seg2 = re.sub(r'(?<![\w.])alert\(', '(window._gcPT2Note||console.log)(', seg); seg2 = re.sub(r'(?<![\w.(|])window\._gcPT2Note\(', '(window._gcPT2Note||console.log)(', seg2)
if seg2 != seg:
    t = t[:a] + seg2 + t[b:]; n_all += 1
if n_all:
    open(P, 'w', encoding='utf-8').write(t); print('PAYTERMS2: index.html — %d edits applied' % n_all)
else:
    print('PAYTERMS2: index.html already patched')
# the tools copies = their index.html blocks
for tag, fn in (('<script id="gc-patch-propterms">', 'propterms.js'), ('<script id="gc-patch-quickest">', 'quickest_tail.js')):
    path = os.path.join(HERE, fn); body = block_of(t, tag)
    cur = open(path, encoding='utf-8').read()
    if cur.rstrip('\n') != body.rstrip('\n'):
        open(path, 'w', encoding='utf-8').write(body.rstrip('\n') + '\n'); print('PAYTERMS2: %s = its index.html block' % fn)
    else:
        print('PAYTERMS2: %s already the same' % fn)
for path in sorted(set(x[0] for x in X)):
    mine = [(o, nw) for (pp, o, nw) in X if pp == path]
    s0 = open(path, encoding='utf-8').read()
    s1, k = apply(s0, mine, os.path.basename(path))
    if k: open(path, 'w', encoding='utf-8').write(s1); print('PAYTERMS2: %s — %d edits applied' % (os.path.relpath(path, ROOT), k))
    else: print('PAYTERMS2: %s already patched' % os.path.relpath(path, ROOT))
