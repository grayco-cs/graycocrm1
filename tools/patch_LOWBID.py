#!/usr/bin/env python3
"""Idempotent patch LOWBID — "we have to be able to notice when we are low" (owner 12/15: Shelby County office, Proud Moments and
Longhorn came in low on a couple of trades).

  python3 tools/patch_LOWBID.py [index.html]

  1. Loads /lowbid-core.js (the pure rules + THE THRESHOLDS block) and /lowbid-ui.js (the page side).
  2. Estimate Builder: renderSummary starts the 📉 Low-bid check (a MutationObserver on the totals, debounced, local only); Save keeps the
     job size typed in the check and the "sent anyway" log on the estimate (doSave carries lowBidSF / lowBidLog; _gcLowBid.onSave).
     Status → Submitted in the builder is checked by lowbid-ui.js itself (a change listener — no edit here).
  3. 📤 Send estimate (ESTPDF send sheet): the low-bid warning sheet first (never a block — "Send anyway" + a reason).
  4. 🧮 Estimating dashboard: ✅ Bid submitted with a typed bid amount, and a lead set to Submitted, are checked against history;
     the reason is kept on the lead (saveDue carries lowBidLog).
Every anchor must occur exactly once (else nothing is written). A second run prints "already patched".
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '__GC_PATCH_LOWBID__'
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched'); sys.exit(0)

EDITS = []
def once(old, new, label):
    EDITS.append((old, new, label))

# 1. the two files
RF = '<script src="rowfix.js"></script>   <!-- patch ROWFIX: Projects rows, their decorations and clicks resolve by job id -->'
once(RF,
     RF + '\n<script src="lowbid-core.js"></script>   <!-- patch LOWBID: low-bid rules + the thresholds block (pure; the test uses the same file) -->\n'
     '<script src="lowbid-ui.js"></script>   <!-- patch LOWBID (' + MARK + '): 📉 Low-bid check in the builder, the warning sheet before send / submit / a typed bid amount, 🔎 Check past bids -->',
     'scripts')

# 2. the builder
once("function renderSummary(){try{try{_gcAutoComMargin();}catch(_e){}",
     "function renderSummary(){try{try{window._gcLowBid&&window._gcLowBid.watch();}catch(_lb){}/* patch LOWBID */try{_gcAutoComMargin();}catch(_e){}",
     'renderSummary')
once("['fromPlan','pbPlanName','pbWritten'",
     "['lowBidLog','lowBidSF',/* patch LOWBID */'fromPlan','pbPlanName','pbWritten'",
     'doSave carry')
once("est.jobType=(qs('ej-type')||{}).value||'';est.savedAt=new Date().toISOString();est.updatedAt=est.savedAt;   /* patch EST */",
     "est.jobType=(qs('ej-type')||{}).value||'';est.savedAt=new Date().toISOString();est.updatedAt=est.savedAt;   /* patch EST */\n"
     "  try{ if(window._gcLowBid&&window._gcLowBid.onSave) window._gcLowBid.onSave(est,_slot); }catch(_lb){}   /* patch LOWBID: the job size + the sent-anyway log stay with the estimate */",
     'doSave onSave')

# 3. 📤 Send estimate
once("  q('[data-send]').onclick = function(){\n    var b = q('[data-send]'); b.disabled = true;",
     "  q('[data-send]').onclick = function(){\n"
     "    if (W._gcLowBid && W._gcLowBid.gate && !ov.__lbOk) { var _lbSync = true, _lbNow = false; W._gcLowBid.gate({ est: e, action: 'send' }, function(){ if (_lbSync) { _lbNow = true; return; } ov.__lbOk = true; q('[data-send]').click(); }); _lbSync = false; if (!_lbNow) return; }   /* patch LOWBID: a low bid is warned about first (never blocked); no flags → sends straight on */\n"
     "    var b = q('[data-send]'); b.disabled = true;",
     'send sheet')

# 4. 🧮 Estimating: a typed bid amount, a lead set to Submitted
once("['bidStatus', 'submittedAt', 'bidAmount', 'stage', 'wonAt', 'lostAt', 'estimateStartedAt'].forEach(function(f){ if (more[f] != null) l[f] = more[f]; });",
     "['bidStatus', 'submittedAt', 'bidAmount', 'stage', 'wonAt', 'lostAt', 'estimateStartedAt', 'lowBidLog' /* patch LOWBID */].forEach(function(f){ if (more[f] != null) l[f] = more[f]; });",
     'saveDue fields')
once("function setStatus(id, st){\n  var at = nowIso(), more = { bidStatus: st };",
     "function setStatus(id, st, _lb){\n"
     "  if (st === 'Submitted' && !_lb && W._gcLowBid && W._gcLowBid.gateManual) { var _l0 = findLead(id) || {}, _a0 = amountOf(_l0); if (_a0 > 0) return W._gcLowBid.gateManual({ lead: _l0, amount: _a0, action: 'submitted' }, function(en){ setStatus(id, st, en || true); }, { back: function(){ try { var _sel = document.querySelector('#gc-la-dash tr[data-id=\"' + (W.CSS && CSS.escape ? CSS.escape(id) : id) + '\"] .gc-la-st'); if (_sel) _sel.value = statusOf(findLead(id) || {}); } catch (e) {} } }); }   /* patch LOWBID */\n"
     "  var at = nowIso(), more = { bidStatus: st };\n"
     "  if (_lb && _lb.at) more.lowBidLog = arr((findLead(id) || {}).lowBidLog).concat([_lb]).slice(-50);   /* patch LOWBID: sent anyway — who, when, why, which flags */",
     'setStatus')
once("  p.querySelector('[data-save]').onclick = function(){ var v = s(p.querySelector('.gc-la-amt').value); closePop(); var more = { bidStatus: 'Submitted', submittedAt: nowIso() }; if (v) more.bidAmount = parseFloat(v) || 0; saveDue(id, s(l.bidDue), false, more).then(function(){ note(s(l.name) + ': submitted' + (v ? ' (' + money(+v) + ')' : '')); mountDash(); }); };",
     "  p.querySelector('[data-save]').onclick = function(){ var v = s(p.querySelector('.gc-la-amt').value); closePop(); var go = function(en){ var more = { bidStatus: 'Submitted', submittedAt: nowIso() }; if (v) more.bidAmount = parseFloat(v) || 0; if (en && en.at) more.lowBidLog = arr(l.lowBidLog).concat([en]).slice(-50); saveDue(id, s(l.bidDue), false, more).then(function(){ note(s(l.name) + ': submitted' + (v ? ' (' + money(+v) + ')' : '')); mountDash(); }); };"
     " if (v && parseFloat(v) > 0 && W._gcLowBid && W._gcLowBid.gateManual) W._gcLowBid.gateManual({ lead: l, amount: parseFloat(v), action: 'manual' }, go); else go(null); };   /* patch LOWBID: a typed bid amount is checked against similar past jobs */",
     'markSubmitted')

# 5. 📐 Quick estimate (phones — lump sums per trade typed by hand): 📤 Send is checked first; the reason goes on the saved estimate
once("  st.busy = true; var b = D.querySelector('#gc-qe [data-qe=\"send\"]');",
     "  if (W._gcLowBid && W._gcLowBid.gate && !st.__lbOk) { var _e0 = null; try { _e0 = build('draft'); } catch (_x) {} if (_e0) return W._gcLowBid.gate({ est: _e0, action: 'send' }, function(en){ st.__lbLog = en || null; st.__lbOk = true; try { send(); } finally { st.__lbOk = false; } }); }   /* patch LOWBID */\n"
     "  st.busy = true; var b = D.querySelector('#gc-qe [data-qe=\"send\"]');",
     'quick estimate send')
once("  var e = build(mode); put(e); st.id = e.id; st.dirty = false;",
     "  var e = build(mode); if (st.__lbLog && st.__lbLog.at) { e.lowBidLog = arr(e.lowBidLog).concat([st.__lbLog]).slice(-50); st.__lbLog = null; }   /* patch LOWBID */\n  put(e); st.id = e.id; st.dirty = false;",
     'quick estimate save')

for old, new, label in EDITS:
    n = src.count(old)
    assert n == 1, ('LOWBID anchor count != 1', label, n)
for old, new, label in EDITS:
    src = src.replace(old, new)
open(path, 'w', encoding='utf-8').write(src)
# the same edit in the tools/*.js source copies that carry an anchor (tools/estpdf_tail.js = the ESTPDF send sheet)
touched = []
for tn in ['estpdf_tail.js']:
    tp = os.path.join(HERE, tn)
    if not os.path.exists(tp): continue
    t = open(tp, encoding='utf-8').read(); t0 = t
    for old, new, label in EDITS:
        if t.count(old) == 1 and new not in t: t = t.replace(old, new)
    if t != t0: open(tp, 'w', encoding='utf-8').write(t); touched.append(tn)
print('LOWBID: patched', path, '|', len(EDITS), 'edits | tools updated:', ', '.join(touched) or 'none')
