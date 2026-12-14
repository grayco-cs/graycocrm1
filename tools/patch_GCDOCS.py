#!/usr/bin/env python3
"""patch GCDOCS — 🛡 GC paperwork on the job page (owner 12/14).

  python3 tools/patch_GCDOCS.py [index.html]

  1. An empty slot  <div data-gcdocs-pid=<job id>>  right under the job page's money tiles (the strip fills it; hidden until it has
     something to show — staff by role only).
  2. Loads /gcdocs.js at the end of the page (the strip: COI requested / received, W-9 posted, schedule of values draft / approved /
     posted, with buttons). The work itself is server-side (netlify/functions/_lib/gcdocs.js).
  3. 💵 Pay on completion in the Estimate Builder's payment-terms area (PMs / APMs / estimators / admins): the draw schedule
     "oncomp" (one final invoice), the proposal says "Payment due in full upon completion", the job made from it bills lump sum at
     completion with no retainage (a contract's billing setup wins).
A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
ipath = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
src = open(ipath, encoding='utf-8').read()
changed = False

ANCHOR = 'e.jsx("div",{style:{display:"flex",gap:0,marginBottom:12,borderBottom:`2px solid ${u.bdr}`,overflowX:"auto"},children:[(window._gcInsTabBtn?'
SLOT = 'e.jsx("div",{"data-gcdocs-pid":j.id,style:{display:"none"}})/* patch GCDOCS */,'
if '"data-gcdocs-pid":j.id' not in src:
    assert src.count(ANCHOR) == 1, 'job page tab bar anchor not found exactly once'
    src = src.replace(ANCHOR, SLOT + ANCHOR)
    changed = True

TAG = '<script src="gcdocs.js"></script>   <!-- patch GCDOCS: 🛡 GC paperwork strip on the job page (COI / W-9 / schedule of values) -->'
if 'src="gcdocs.js"' not in src:
    src = src.rstrip('\n') + '\n' + TAG + '\n'
    changed = True

# ── 💵 Pay on completion (owner 12/14) — the Estimate Builder's "📋 Terms on this proposal" payment-terms area only ──
PAYC = [
  ("var PLANS = { c1040: 'Commercial 10 / 40 / 40 / 10',",
   "var PLANS = { oncomp: '💵 Pay on completion — 100% when the job is complete', /* patch GCDOCS-PAYC */ c1040: 'Commercial 10 / 40 / 40 / 10',"),
  ("  else if (key === 'c1040') pcts([[10, 'signing', '10% deposit'], [40, 'pct50', '40%'], [40, 'complete', '40%'], [10, 'punch', '10% retainage']]);",
   "  else if (key === 'oncomp') pcts([[100, 'finished', 'Payment in full on completion']]);   /* patch GCDOCS-PAYC: one final invoice, no draws */\n  else if (key === 'c1040') pcts([[10, 'signing', '10% deposit'], [40, 'pct50', '40%'], [40, 'complete', '40%'], [10, 'punch', '10% retainage']]);"),
  ("    '<label class=\"l\" for=\"ej-pt-psrc\">Payment terms</label><select id=\"ej-pt-psrc\">",
   "    (canOnComp() ? '<div class=\"add\" data-pt-oncomp-row style=\"align-items:center;flex-wrap:wrap\"><button type=\"button\" class=\"b\" data-pt-oncomp aria-pressed=\"' + (S2.plan.key === 'oncomp') + '\" style=\"' + (S2.plan.key === 'oncomp' ? 'background:#ecfdf5;border-color:#059669;color:#065f46' : '') + '\">' + (S2.plan.key === 'oncomp' ? '✓ ' : '') + '💵 Pay on completion</button><span style=\"font-size:12px;color:#4b5563\">' + (S2.plan.key === 'oncomp' ? 'Payment due in full upon completion — one final invoice, no draws, no retainage. Tap again to go back.' : 'One tap: payment in full when the job is complete (one final invoice).') + '</span></div>' : '') +   /* patch GCDOCS-PAYC */\n    '<label class=\"l\" for=\"ej-pt-psrc\">Payment terms</label><select id=\"ej-pt-psrc\">"),
  ("  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pt-add],[data-pt-rules],[data-pt-mydef]') : null; if (!b) return;",
   "  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pt-add],[data-pt-rules],[data-pt-mydef],[data-pt-oncomp]') : null; if (!b) return;\n"
   "  if (b.hasAttribute('data-pt-oncomp')) { ev.preventDefault(); var so = slotState(); if (!so || !canOnComp()) return; var on0 = state(builderEst()).plan.key === 'oncomp', cpo = state(builderEst()).pay;   /* patch GCDOCS-PAYC: 💵 Pay on completion */\n"
   "    if (on0) { so.draw = null; so.pay = so.pay ? Object.assign({}, so.pay, { final: '', mode: '' }) : null; }\n"
   "    else { so.draw = { key: 'oncomp', _fe: true, by: 'person', at: nowIso() }; so.pay = { key: cpo.key, days: cpo.days, final: 'completion', mode: 'oncomp', _fe: true, by: 'person', at: nowIso() }; so.payPicked = true; }\n"
   "    box0(); return; }"),
  ("  if (P.final === 'completion') sentence += ' Final payment is due on completion.';   /* patch PROPFIX: a person's terms — the words only */",
   "  if (P.final === 'completion') sentence += ' Final payment is due on completion.';   /* patch PROPFIX: a person's terms — the words only */\n"
   "  if (st.plan && st.plan.key === 'oncomp') sentence = 'Payment due in full upon completion' + (d ? ' (' + P.label + ' from the completion invoice).' : '.');   /* patch GCDOCS-PAYC */"),
  ("    if (isNew && kindOf(p, est) === 'insurance' && p.drawPlan && p.drawPlan.key === 'ins') {",
   "    if (p.drawPlan && p.drawPlan.key === 'oncomp' && W._gcBillCore && (!p.billing || !p.billing.setAt || (p.billing.source && p.billing.source.oncomp))) {   /* patch GCDOCS-PAYC: one final invoice at completion; a billing setup from the contract wins */\n"
   "      var bO = W._gcBillCore.clean({ method: 'lump', retainage: { work: 0 }, terms: { kind: P.days ? 'net' : 'receipt', days: P.days } }); bO.source = { oncomp: true, file: 'estimate ' + s(est.num || est.name || est.id), at: now, by: 'Pay on completion (estimate)' }; bO.setAt = now; bO.setBy = 'Pay on completion (estimate)';\n"
   "      p.billing = bO; p.retainagePct = 0; p.drawSchedule = ''; p.payOnCompletion = true; }\n"
   "    if (isNew && kindOf(p, est) === 'insurance' && p.drawPlan && p.drawPlan.key === 'ins') {"),
  ("function canPref(){ if (!meEmail()) return false;",
   "function canOnComp(){ if (isAdmin()) return true; var r = ''; try { r = T() && T().roleOf ? T().roleOf(meUser() || {}) : ''; } catch (x) {} var r2 = ''; try { r2 = String((meUser() || {}).role || ''); } catch (x) {} return ['owner', 'admin', 'estimator', 'pm', 'apm'].indexOf(r) >= 0 || /project manager|\\bapm\\b|assistant p|estimat/i.test(r2); }   /* patch GCDOCS-PAYC: PMs / APMs / estimators / admins (by role) */\n"
   "function canPref(){ if (!meEmail()) return false;"),
]
if 'patch GCDOCS-PAYC' not in src:
    for a, b2 in PAYC:
        assert src.count(a) == 1, 'PAYC anchor: ' + a[:70]
        src = src.replace(a, b2)
    changed = True

if changed:
    open(ipath, 'w', encoding='utf-8').write(src)
print('patched' if changed else 'already patched')
