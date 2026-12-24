#!/usr/bin/env python3
"""patch CLAIMSTEPS (owner 12/24: everything in insurance has steps and is automatic): a claim shows its steps with one next button, at most six tabs and "More"
(claimsteps-core.js, claimsteps-ui.js); the Insurance page starts with "Do these today". The ten status buttons are folded under the steps. Needs patch CLAIMBOX. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
if 'patch CLAIMBOX' not in t: sys.exit('CLAIMSTEPS: run tools/patch_CLAIMBOX.py first')
def once(a, b, what):
    global t, n
    if b in t: return
    if t.count(a) != 1: sys.exit('CLAIMSTEPS: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
once("""docs: docsTab, checklist: checklistTab, sync: syncTab }[A.S.tab] || overviewTab);
""", """docs: docsTab, checklist: checklistTab, sync: syncTab }[A.S.tab] || overviewTab);
    var page = body(c, m, p), cst = window._gcClaimSteps ? window._gcClaimSteps.wrap(A, c, tabs, page, steps) : '';   /* patch CLAIMSTEPS */
""", 'claimView')
once("""        slaChips(c) + '<span class="gcbb-sp" style="flex:1"></span><button class="gcbb-btn sm" data-a="easyon">""", """        (cst ? '' : slaChips(c)) + '<span class="gcbb-sp" style="flex:1"></span><button class="gcbb-btn sm" data-a="easyon">""", 'the due chips')
once("""      steps + '<div class="gcbb-tabs" role="tablist">' + tabs.map(""", """      (cst || steps + '<div class="gcbb-tabs" role="tablist">' + tabs.map(""", 'the tabs')
once("""+ t[1] + '</button>'; }).join('') + '</div>' +
      body(c, m, p) + '</div>';""", """+ t[1] + '</button>'; }).join('') + '</div>' +
      page) + '</div>';""", 'the body')
once("""  var ap = apprRowsFor(c);
  return next + auto""", """  var ap = apprRowsFor(c);
  { var cst = window._gcClaimSteps ? window._gcClaimSteps.easy(A, c) : null; if (cst) { next = cst.next; strip = cst.strip; } }   /* patch CLAIMSTEPS: the same next step here */
  return next + auto""", 'the easy screen')
once("""+ '<div class="gcbb-etimers">' + slaChips(c) + '</div>' + strip + tiles;""", """+ (cst ? '' : '<div class="gcbb-etimers">' + slaChips(c) + '</div>') + strip + tiles;""", 'the easy due chips')
once("""    '<div class="ins4b-views" role="tablist">' + VIEWS.map(""", """    (W._gcClaimSteps ? W._gcClaimSteps.todayHtml(A) : '') + /* patch CLAIMSTEPS */
    '<div class="ins4b-views" role="tablist">' + VIEWS.map(""", 'the list')
# an e-mail from the adjuster, or an answer of ours to him, is contact: the "every 7 days" clock starts again from it
once("""function slas(c, st, now){
""", """function mailTouch(c, only){   /* patch CLAIMSTEPS: the last e-mail with the insurance side on this claim; only 'in' = theirs */
  try {
    var cu = low((proj(c.projectId) || {}).email) || '-', own = low(c.email) || '-', P = function(e){ e = low(e); return !!e && e !== cu && e !== own; }, l = [];
    inboxItems().forEach(function(x){ if (x.match && s(x.match.claimId) === s(c.id) && /^(applied|applying|matched)$/.test(s(x.status)) && P((x.from || {}).email) && !/customer|homeowner/i.test(s((x.sender || {}).kind))) l.push(s(x.at)); });
    if (only !== 'in') outboxFor(c.id).forEach(function(o){ if (o.program === 'email' && o.status === 'sent' && P(o.to)) l.push(s(o.sentAt)); });
    return l.filter(Boolean).sort().pop() || '';
  } catch (e) { return ''; }
}
function slas(c, st, now){
""", 'mailTouch')
once(""".concat(arr(c.followups).map(function(f){ return f.at; })).filter(Boolean).sort().pop();""", """.concat(arr(c.followups).map(function(f){ return f.at; })).concat([mailTouch(c)]).filter(Boolean).sort().pop();""", 'the 7 day clock')
once("""window._gcClaims = {
  open: openOverlay,""", """window._gcClaims = {
  mailTouch: mailTouch,   /* patch CLAIMSTEPS */
  open: openOverlay,""", 'the way to it')
once("""var x = c.ins4 || {}, l = [s(x.adjLast), phaseAt(c, 'Submitted to carrier')]""", """var x = c.ins4 || {}, l = [s(x.adjLast), G().mailTouch ? G().mailTouch(c) : '', phaseAt(c, 'Submitted to carrier')]""", 'last contact')
once("""  if (x.waitAdj && x.waitAdj.since && daysBetween(x.waitAdj.since) * 24 >= C.waitHours) add(""", """  if (x.waitAdj && x.waitAdj.since && !(G().mailTouch && G().mailTouch(c, 'in') > s(x.waitAdj.since)) && daysBetween(x.waitAdj.since) * 24 >= C.waitHours) add(""", 'waiting for him')
once("""<script src="claimbox-ui.js" defer></script>""", """<script src="claimbox-ui.js" defer></script><script src="claimsteps-core.js" defer></script><script src="claimsteps-ui.js" defer></script>""", 'the script tag')
once("""data-v="' + esc(e.id) + '">📋 Make a scope (no prices)</button>""", """data-v="' + esc(e.id) + '">📋 Make a scope (no prices)</button>' + (W._gcClaimSteps ? '<button class="gcbb-btn sm" data-a="cstmats" data-v="' + esc(e.id) + '">Materials list</button>' : '') + '""", 'the materials button')
if n: open(P, 'w', encoding='utf-8', newline='').write(t)
print('CLAIMSTEPS patched (%d)' % n if n else 'CLAIMSTEPS already patched')
