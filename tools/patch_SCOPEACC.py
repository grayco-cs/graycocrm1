#!/usr/bin/env python3
"""Idempotent patch SCOPEACC: the 📐 Plans → Scopes finder's honest % + the ✅ Review scopes window (owner 12/16).

What goes into index.html:
  1. <script src="scopeacc-core.js"> (window.GCScopeAcc: the % per evidence tier, the review rules) and <script src="scopeacc-ui.js">
     (window._gcScopeReview: lowest % first, ✅ Keep / ✖ Not in scope / ✏️ Rename, Accept all ≥ 90 % with evidence, jump to the page),
     right after the ESTFIX6 scripts.
  2. In the 📐 Plans to bid window (the PLANSCOPE block — the same edits in its word-for-word copy tools/planscope.js):
       · 📝 Draft scopes: a "✅ Review scopes" button, each trade's "NN% · <evidence tier>" pill and its why line
       · the button opens the review (with the unsaved edits when there are any) and reloads the drafts after it saves
Server half: netlify/functions/planscope.js (op scopelabels, ?scopelabels, ?planpage), _lib/planscope.js (evidence + % per draft).
Usage: python3 tools/patch_SCOPEACC.py [index.html] [tools/planscope.js]
"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
q = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, 'planscope.js')

TAGS = ('<script src="scopeacc-core.js"></script>   <!-- patch SCOPEACC: the scope finder\'s honest % per evidence tier + review rules (window.GCScopeAcc) -->\n'
        '<script src="scopeacc-ui.js"></script>   <!-- patch SCOPEACC: ✅ Review scopes — lowest % first, one tap each, Accept all ≥ 90 % with evidence -->\n')
TAG_AFTER = '<script src="estfix6-ui.js"></script>'

EDITS = [
  ('review button',
   """'<div><button type="button" class="btn p" data-psc="build">📐 Build scopes from plans</button>' + (D2.length ?""",
   """'<div>' + (D2.length ? '<button type="button" class="btn p" data-psc="sareview" title="Lowest % first — keep / not in scope / rename in one tap">✅ Review scopes</button>' : '') + '<button type="button" class="btn' + (D2.length ? '' : ' p') + '" data-psc="build">📐 Build scopes from plans</button>' + (D2.length ?"""),
  ('pill helpers',
   """function drawScopes(v){""",
   """/* patch SCOPEACC: the finder's % per trade (the evidence tier's hit rate on the labelled benchmark — scopeacc-core.js) + why */
function saPill(d){ if (typeof d.conf !== 'number') return ''; return ' <span class="pill ' + (d.conf >= 90 ? 'grn' : d.conf >= 60 ? 'yel' : 'red') + '" title="' + esc(s(d.confRule) + (d.confBasis ? ' — ' + d.confBasis : '')) + '">' + d.conf + '% · ' + esc(d.confLabel) + '</span>'
  + (d.review ? ' <span class="pill gry">' + (d.review.decision === 'keep' ? '✅ kept' : d.review.decision === 'no' ? '✖ not in scope' : '✏️ renamed') + '</span>' : d.question ? ' <span class="pill red">⚠ question</span>' : ''); }
function saWhy(d){ return s(d.confWhy) ? '<div class="sm src" style="margin:-2px 0 6px">' + esc(d.confWhy) + '</div>' : ''; }
function drawScopes(v){"""),
  ('pill',
   """<h2>' + esc(d.trade) + (d.selfPerform""",
   """<h2>' + esc(d.trade) + saPill(d) + (d.selfPerform"""),
  ('why line',
   """> post this trade</label></div>'""",
   """> post this trade</label></div>' + saWhy(d)"""),
  ('open the review',
   """if (a === 'reload') return load();""",
   """if (a === 'reload') return load();
  if (a === 'sareview') { grabDrafts(); if (!W._gcScopeReview) return toast('The review is still loading — try again.', true);   /* patch SCOPEACC */
    return W._gcScopeReview.open(ST.jobId, { drafts: ST.dirty ? ST.drafts : null, title: s(obj(obj(ST.v).job).title), onDone: function(){ ST.dirty = false; load(); } }); }"""),
]

def patch(path, tags):
    t = open(path, encoding='utf-8').read(); orig = t
    if tags:
        if TAGS not in t:
            assert t.count(TAG_AFTER) == 1, ('SCOPEACC anchor', TAG_AFTER, t.count(TAG_AFTER))
            i = t.index(TAG_AFTER); j = t.index('\n', i) + 1
            t = t[:j] + TAGS + t[j:]
        assert t.count(TAGS) == 1, 'SCOPEACC: script tags twice'
    for name, a, b in EDITS:
        if b in t:
            assert t.count(b) == 1, ('SCOPEACC: twice', name)
            continue
        assert t.count(a) == 1, ('SCOPEACC anchor', name, t.count(a), os.path.basename(path))
        t = t.replace(a, b)
    if t == orig:
        print('SCOPEACC: already patched', os.path.basename(path)); return False
    open(path, 'w', encoding='utf-8').write(t); print('SCOPEACC: patched', os.path.basename(path)); return True

a = patch(p, True)
b = patch(q, False)
if not a and not b:
    print('SCOPEACC: already patched')
