#!/usr/bin/env python3
"""patch XACTCMP (owner 12/24: our estimate and the adjuster's side by side): the comparison uses xactcmp-core.js (pairs by action, size, surface and
room; joins remove + install and split lines; asks when it is not sure), the sections in the order a person reads them, the page of each line, and what an
estimate that the server already filed still needs from the page. Needs patch XACTIN. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
if 'patch XACTIN' not in t: sys.exit('XACTCMP: run tools/patch_XACTIN.py first')
def once(a, b, what):
    global t, n
    if b in t: return
    if t.count(a) != 1: sys.exit('XACTCMP: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1

once("""function compareEstimates(ce, ge, opt){
""", """function compareEstimates(ce, ge, opt){
  if (window.GCXactCmp) return window.GCXactCmp.compare(ce, ge, Object.assign({ tradeOf: tradeOf }, opt));   /* patch XACTCMP: /xactcmp-core.js, the same on the server */
""", 'compareEstimates')
once("""function leftovers(carrierEst, graycoEst, opt){
""", """function leftovers(carrierEst, graycoEst, opt){
  if (window.GCXactCmp) { var X = window.GCXactCmp.match(carrierEst, graycoEst, opt || {}); return { carrier: X.onlyC, grayco: X.onlyG }; }   /* patch XACTCMP */
""", 'leftovers')
once("""  ['missing', 'Missing from carrier', 'We have it, the carrier does not — they took it away'],
  ['carrierOnly', 'Carrier only', 'The carrier added it, or we missed it'],
  ['qty', 'Quantity differences', 'Same item, different amount (squares, SF, waste %)'],
  ['price', 'Price differences', 'Same item and amount, different unit price or price list'],
  ['adj', 'O&P / tax / depreciation', 'Overhead & profit, sales tax and depreciation'],
  ['same', 'Matched the same', 'Both estimates agree']""", """  /* patch XACTCMP: in the order a person reads them */
  ['missing', 'They took out', 'On our estimate, not on theirs.'],
  ['qty', 'They cut the quantity', 'The same item with another quantity. A minus sign means theirs is higher.'],
  ['price', 'They lowered the price', 'The same item and quantity at another price. A minus sign means theirs is higher.'],
  ['carrierOnly', 'They added', 'On their estimate, not on ours.'],
  ['adj', 'O&P, tax and depreciation', 'Overhead and profit, sales tax and what they hold back.'],
  ['same', 'Same', 'Both estimates agree.']""", 'the sections')
once("""(num(l.op) ? ' · O&amp;P ' + money(l.op) : '') + '</span>';
}""", """(num(l.op) ? ' · O&amp;P ' + money(l.op) : '') + (num(l.page) ? ' · page ' + num(l.page) : '') + '</span>' + (l.parts ? '<span class="r">' + l.parts.map(function(p){ return 'line ' + esc(p.line) + ' ' + esc(p.desc) + ': ' + money(p.rcv) + (num(p.page) ? ', page ' + num(p.page) : ''); }).join('<br>') + '</span>' : '') /* patch XACTCMP */;
}""", 'sideLine')
once("""  if (x.possible) tags.push('<span class="gcbb-tag warn">possible match · ' + Math.round(x.conf * 100) + ' %</span>');""", """  if (x.possible) tags.push('<span class="gcbb-tag warn">Same item?' + (x.ask ? ' ' + esc(x.ask.charAt(0).toUpperCase() + x.ask.slice(1)) : '') + '</span>');   /* patch XACTCMP: why it asks */""", 'the question')
once("""✕ Not the same — split</button>';""", """Not the same</button>';""", 'the split button')
once("""+ (num(x.delta) > 0.004 ? '' : ' disabled title="Only lines where the carrier is lower"') + '>Request in supplement</button>';""", """+ (num(x.delta) > 0.004 && !x.possible ? '' : ' disabled title="' + (x.possible ? 'First say if it is the same item' : 'Only lines where they pay less') + '"') + '>We did or need this</button>';   /* patch XACTCMP: never asked for before a person said what it is */""", 'the mark button')
once("""data-v="' + key + '">Accept carrier</button>';""", """data-v="' + key + '">Leave it</button>';""", 'the accept button')
once("""return (marks[x.key] || {}).mark === 'request' && num(x.delta) > 0.004; }).map(""", """return (marks[x.key] || {}).mark === 'request' && num(x.delta) > 0.004 && !x.possible; }).map(""", 'supplementItems')
once("""  if (arr(c.estimates).some(function(e){ return e.id === estId; })) return Promise.resolve();
  var meta = {""", """  if (arr(c.estimates).some(function(e){ return e.id === estId; })) return settleInbound(claimId, estId);
  var meta = {""", 'importInbound')
if 'function settleInbound(' not in t:   # patch XACTSKETCH changed a word in it since: once is enough
  once("""/* patch XACTIN: read here; clear → the next version""", """/* patch XACTCMP: the server filed and compared it already (_lib/claimest.js): the page does its own part once — empty fields, the step, our own version to approve */
function settleInbound(claimId, estId){
  var e = arr((claim(claimId) || {}).estimates).find(function(x){ return x.id === estId; }); if (!e || !e.server || e.settled || e.deleted) return Promise.resolve();
  return mutate(claimId, function(c){ var x = arr(c.estimates).find(function(y){ return y.id === estId; }); x.settled = nowIso(); x.updatedAt = nowIso(); autoFillFrom(c, x); if (!c.inboxReview && sideOf(x) === 'carrier') { var r = arr(c.compares).find(function(y){ return y && y.carrierId === estId; }); if (!c.inboxReviewSeen || c.inboxReviewSeen.estId !== estId) c.inboxReview = { estId: estId, graycoId: r ? r.graycoId : '', at: nowIso(), text: 'The adjuster’s estimate came by e-mail.' + (r ? '' : ' Add our estimate to compare them.') }; } }).then(function(c){
    if (sideOf(e) === 'grayco') enqueue(c, 'estimate', e.id, e.label + ' (v' + e.version + '): RCV ' + money(e.totals.rcv) + ', depreciation ' + money(e.totals.dep) + ', ACV ' + money(e.totals.acv), null, { what: 'GrayCo estimate' });
    if (c.phase === 'New loss' || c.phase === 'Inspection') return movePhase(c.id, 'Estimate written');
    if (e.kind === 'supplement' && phaseIdx(c.phase) >= phaseIdx('Approved') && phaseIdx(c.phase) < phaseIdx('Work')) return movePhase(c.id, 'Supplement');
  });
}
/* patch XACTIN: read here; clear → the next version""", 'settleInbound')
once("""side = side === 'grayco' && !fromUs ? 'carrier' : side || (fromUs ? '' : 'carrier');""", """side = side === 'grayco' && !fromUs ? '' : side || (fromUs ? '' : 'carrier');   /* patch XACTCMP: our own estimate sent back: a person says whose it is */""", 'the side')
once("""<script src="xactread-core.js" defer></script><script src="xactin-ui.js" defer></script>""", """<script src="xactread-core.js" defer></script><script src="xactcmp-core.js" defer></script><script src="xactin-ui.js" defer></script><script src="xactcmp-ui.js" defer></script>""", 'the script tags')
once("""new Error('Mark at least one line “Request in supplement” first (lines where the carrier is lower).')""", """new Error('Press “We did or need this” on at least one line first.')""", 'the error')
once("""Mark lines “Request in supplement” to build the request.</p>""", """Press “We did or need this” on a line and it goes into the supplement.</p>""", 'the hint')
once("""' possible match' + (R.possible === 1 ? '' : 'es') + ' to check</span>'""", """' to check: same item?</span>'""", 'the count')
once("""text: 'The carrier sent a revised estimate by e-mail. Import or build GrayCo’s estimate to compare it.'""", """text: 'The adjuster’s estimate came by e-mail. Add our estimate to compare them.'""", 'the review text')
once("""u > 0.004 ? 'Carrier is ' + money(u) + ' lower' : u < -0.004 ? 'Carrier is ' + money(-u) + ' higher' : 'Carrier and GrayCo match'""", """u > 0.004 ? 'Theirs is ' + money(u) + ' lower' : u < -0.004 ? 'Theirs is ' + money(-u) + ' higher' : 'Both come to the same total'""", 'the headline')
once("""function cmpPanel(c, l){
""", """function cmpPanel(c, l, A){
  if (window._gcXactCmpUI && A) return window._gcXactCmpUI.slots(A, c);   /* patch XACTCMP: ours and the adjuster's side by side (xactcmp-ui.js) */
""", 'cmpPanel')
once("""var up = cmpPanel(c, l) + ""","""var up = cmpPanel(c, l, A) + """, 'estimateTab')
once("""+ suppPanel(A, c, R) + ctl + body + historyPanel(c, R)""", """+ suppPanel(A, c, R) + ctl + body + (window._gcXactCmpUI ? window._gcXactCmpUI.panel(A, c, R) : '') + historyPanel(c, R)""", 'the compare page')
once("""var marks = (R.rec || {}).marks || {}, req = supplementItems(R, marks), reqTot""", """var marks = (R.rec || {}).marks || {}, XA = window._gcXactCmpUI ? window._gcXactCmpUI.chosen(c, R) : { items: [], need: [] }, req = supplementItems(R, marks).concat(XA.items), reqTot""", 'the request list')
once("""  var items = supplementItems(R, (R.rec || {}).marks); if (!items.length)""", """  var XA = window._gcXactCmpUI ? window._gcXactCmpUI.chosen(c, R) : { items: [], need: [] }; if (XA.need.length) return Promise.reject(new Error('Quantity or price needed: ' + XA.need.join(', ') + '.'));   /* patch XACTCMP */
  var items = supplementItems(R, (R.rec || {}).marks).concat(XA.items); if (!items.length)""", 'buildSupplement')
# a newer version of either side is what opens, not the pair that was compared last month
once("""  if (!has(ch.carrier, A.S.cmpC)) A.S.cmpC = rec && has(ch.carrier, rec.carrierId)""", """  if (rec) { var newer = function(list){ var e = list.filter(function(x){ return x.source !== 'builder'; }).pop(); return !!e && s(e.importedAt) > s(rec.savedAt); }; if (newer(ch.carrier) || newer(ch.grayco)) rec = null; }   /* patch XACTCMP */
  if (!has(ch.carrier, A.S.cmpC)) A.S.cmpC = rec && has(ch.carrier, rec.carrierId)""", 'cmpPick')
once("""⚖ Compare: Carrier vs GrayCo'""", """Compare the estimates'""", 'the button')
once("""<b>⚖ Carrier vs GrayCo</b>""", """<b>Compare the estimates</b>""", 'the title')
once("""    if (!r.est || r.wait || !side) return mutate(claimId""", """    /* patch XACTCMP: only the adjuster on this claim (or a colleague at the same company) changes it by himself; same rule as the server's _lib/claimest.js notBy() */
    var no2 = (function(c, S, from){ if (fromUs && !S) return ''; if (S && (S.hold || S.kind !== 'adjuster')) return 'Sent by ' + (S.kind === 'contact' ? 'someone in our contacts, not the adjuster' : 'a sender the CRM could not confirm, not the adjuster') + '. Whose estimate is it?'; var on = [c.adjuster, c.deskAdjuster].map(function(a){ return low(a && a.email); }).filter(Boolean), d = from.split('@')[1] || ''; return !on.length || on.indexOf(from) >= 0 || (d && !/^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|aol|icloud|me|mac|comcast|att|bellsouth|sbcglobal|verizon|proton|protonmail|gmx|mail|zoho)\\./.test(d) && on.some(function(y){ return y.split('@')[1] === d; })) ? '' : 'Sent by ' + (from || 'someone') + ', who is not the adjuster on this claim.'; })(claim(claimId) || {}, x.sender, low(x.from && x.from.email));
    if (no2) { r = { est: r.est, wait: true, why: no2 }; if (x.sender) side = ''; }
    if (!r.est || r.wait || !side) return mutate(claimId""", 'who sent it')
if n: open(P, 'w', encoding='utf-8', newline='').write(t)
print('XACTCMP patched (%d)' % n if n else 'XACTCMP already patched')
