#!/usr/bin/env python3
"""patch CLAIMWAY (owner 12/24: the way of an insurance claim): a car into the house, theft and a sewage backup count as insurance and get their cause (one rule, _lib/insrule.js, word for
word in the page; tools/claimauto_block.js too); an insurance lead says its next step; the job's page has a claim block; a claim is given to another Insurance PM with its lead and its job
(claimway-ui.js). Needs patch CLAIMSTEPS. Idempotent."""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b, what):
    global t, n
    if b in t: return
    if t.count(a) != 1: sys.exit('CLAIMWAY: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
def same(path, start, end, what):
    """the block of a file, word for word, in the page"""
    global t, n
    f = open(os.path.join(R, path), encoding='utf-8').read(); i = f.index(start); b = f[i:f.index(end, i) + len(end)]
    if b in t: return
    if t.count(start) != 1: sys.exit('CLAIMWAY: %s found %d times' % (what, t.count(start)))
    j = t.index(start); t = t[:j] + b + t[t.index(end, j) + len(end):]; n += 1
same('netlify/functions/_lib/insrule.js', 'var GC_INSRULE = (function(){', '\n})();\n', 'the one rule')
same('tools/claimauto_block.js', 'function cause(t){', '\nvar PROG', 'the cause')
same('tools/claimauto_block.js', "    causeOfLoss: cause(", "\n", 'the cause on a claim')
once("if (LR_INS_TYPE.test(typ) || LR_INS_TEXT.test(tx)) return roof", "if (LR_INS_TYPE.test(typ) || LR_INS_TEXT.test(tx) || (W._gcInsRule && W._gcInsRule.loss(tx))) return roof", 'the words of a lead')
once("['storm', 'Storm'], ['hail', 'Hail'], ['wind', 'Wind'], ['mold', 'Mold'], ['other', 'Other']];", "['storm', 'Storm'], ['tree', 'Tree'], ['hail', 'Hail'], ['wind', 'Wind'], ['mold', 'Mold'], ['vehicle', 'Vehicle'], ['theft', 'Theft / vandalism'], ['other', 'Other']];", 'the list of losses')
once("  if (/wind/.test(t)) return 'wind';\n  if (/storm|tree|lightning|tornado/.test(t)) return 'storm';", "  if (/vehicle/.test(t)) return 'vehicle';   /* patch CLAIMWAY */\n  if (/theft|vandal|burglar/.test(t)) return 'theft';\n  if (/\\btree/.test(t)) return 'tree';\n  if (/wind/.test(t)) return 'wind';\n  if (/storm|lightning|tornado/.test(t)) return 'storm';", 'the kind of loss')
# Leads
once("""    + (r.note ? '<div class="gclu-np" title="' + r.note.tip + '">📝 ' + r.note.t + '</div>' : '') + '</td>'""", """    + (r.note ? '<div class="gclu-np" title="' + r.note.tip + '">📝 ' + r.note.t + '</div>' : '') + (W._gcClaimWay ? W._gcClaimWay.leadRow(l) : '') /* patch CLAIMWAY */ + '</td>'""", 'the lead row')
once("""  return hd
    + (W._gcBidCoi ? W._gcBidCoi.panel(l, bc) : '')   /* patch BIDCOI */""", """  return hd
    + (W._gcClaimWay ? W._gcClaimWay.leadBox(l) : '')   /* patch CLAIMWAY */
    + (W._gcBidCoi ? W._gcBidCoi.panel(l, bc) : '')   /* patch BIDCOI */""", 'the lead')
# the job's page
once(""""gcdocs-"+j.id)/* patch GCDOCS */,e.jsx("div",{style:{display:"flex",gap:0,marginBottom:12""", """"gcdocs-"+j.id)/* patch GCDOCS */,(window._gcClaimWay?window._gcClaimWay.card(e,j):null)/* patch CLAIMWAY */,e.jsx("div",{style:{display:"flex",gap:0,marginBottom:12""", 'the job page')
once("""  APPS.forEach(function(a){ a.render(); });
});""", """  APPS.forEach(function(a){ a.render(); });
  if (window._gcClaimWay) window._gcClaimWay.paint();   /* patch CLAIMWAY */
});""", 'a change of a claim')
once("""  body.insertBefore(b, body.firstChild);
}

/* ── timers: cheap;""", """  body.insertBefore(b, body.firstChild);
  if (window._gcClaimWay) window._gcClaimWay.dash(jobId, body);   /* patch CLAIMWAY */
}

/* ── timers: cheap;""", 'the phone job screen')
once("""try { if (typeof window.__gcbbSub === 'function') window.__gcbbSub('claim'); } catch (e) {} }, 400); }, 200);
}
function makeProject""", """try { if (typeof window.__gcbbSub === 'function' && !(window._gcClaimWay && document.getElementById('gc-claim-card')) /* patch CLAIMWAY: the job itself; its claim block leads back */) window.__gcbbSub('claim'); } catch (e) {} }, 400); }, 200);
}
function makeProject""", 'open the project')
# the claim
once("""cmpButton(c, 'hdr') + (c.projectId && !A.opts.projectId ? '<button class="gcbb-btn sm" data-a="project">Open project ›</button>' : '') + '</div>' +
      (cst ||""", """cmpButton(c, 'hdr') + (c.projectId && !A.opts.projectId ? '<button class="gcbb-btn sm" data-a="project">Open project ›</button>' : '') + '</div>' +
      (window._gcClaimWay ? window._gcClaimWay.giveHtml(A, c) : '') + /* patch CLAIMWAY */
      (cst ||""", 'the claim')
once("""  return next + auto + suggPanel(c)""", """  return next + auto + (window._gcClaimWay ? window._gcClaimWay.giveHtml(A, c) : '') /* patch CLAIMWAY */ + suggPanel(c)""", 'the easy claim')
once("""function insAll(){ if (Date.now() - INSS.at > 3000)""", """W._gcInsSenior = function(){ return effRole() === 'Insurance' && insAll(); };   /* patch CLAIMWAY */
function insAll(){ if (Date.now() - INSS.at > 3000)""", 'the senior')
once("""function setPm(ids, name){
  var pids = {};""", """function setPm(ids, name){
  var CW = W._gcClaimWay;   /* patch CLAIMWAY: an Insurance PM gets the claim with its lead and its job, and one notice */
  if (CW && s(name) && CW.people().some(function(u){ return low(u.name) === low(name); })) return ids.reduce(function(p, id){ return p.then(function(){ return CW.give(id, name); }); }, Promise.resolve());
  var pids = {};""", 'the list’s PM')
once("""aria-label="PM"><option value="">—</option>' + pms().map(""", """aria-label="PM"><option value="">—</option>' + (W._gcClaimWay && low(W._gcRP && W._gcRP.role && W._gcRP.role()) === 'insurance' ? W._gcClaimWay.people().map(function(u){ return u.name; }) : pms()) /* patch CLAIMWAY */.map(""", 'the list’s names')
once("""<script src="claimsteps-ui.js" defer></script>""", """<script src="claimsteps-ui.js" defer></script><script src="claimway-ui.js" defer></script>""", 'the script tag')
if n: open(P, 'w', encoding='utf-8', newline='').write(t)
print('CLAIMWAY patched (%d)' % n if n else 'CLAIMWAY already patched')
