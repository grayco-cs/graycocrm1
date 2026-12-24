#!/usr/bin/env python3
"""Idempotent patch JOBNOTESTAB (owner 12/23: "Steven says he put notes in but there's no notes section at all for some reason").
  1. tools/jobnotestab.js as <script id="gc-patch-jobnotestab"> after the last script;
  2. the job page's hidden "Customer Notes" tab becomes "📝 Notes", next to Overview, always out (JOBMORE's TABS), every note on top;
     the Overview's Customer Notes card becomes the same list (the last four + a box to add one);
  3. the job's notes list (tools/jobupdates.js) also has the notes typed on the lead the job came from;
  4. the estimate's "Notes on this job" (tools/jobnotes_block.js) also has the notes people post on the job and on the lead.
Usage: python3 tools/patch_JOBNOTESTAB.py [index.html]"""
import os, sys
H = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
src = open(path, encoding='utf-8').read(); did = []
def once(t, old, new, what):
    if new in t: return t
    assert t.count(old) == 1, ('JOBNOTESTAB anchor', what, t.count(old)); did.append(what); return t.replace(old, new)
blk = open(os.path.join(H, 'jobnotestab.js'), encoding='utf-8').read().rstrip('\n'); assert '</script' not in blk
T = '<script id="gc-patch-jobnotestab">\n'; new = T + blk + '\n</script>'
if T in src:
    a = src.index(T); b = src.index('</script>', a) + 9
    if src[a:b] != new: src = src[:a] + new + src[b:]; did.append('block again')
else:
    i = src.rindex('</script>') + 9; src = src[:i] + '\n' + new + src[i:]; did.append('block')
# the tab
src = once(src, '  {id:"overview",         l:"Overview"},\n  {id:"schedule",', '  {id:"overview",         l:"Overview"},\n  {id:"custnotes",        l:window._gcJobNotesTab?window._gcJobNotesTab.label(j):"📝 Notes"},   /* patch JOBNOTESTAB */\n  {id:"schedule",', 'tab')
if '  {id:"custnotes",        l:"Customer Notes"},\n' in src: src = src.replace('  {id:"custnotes",        l:"Customer Notes"},\n', '', 1); did.append('old tab')
src = once(src, 'H==="custnotes"&&e.jsxs("div",{children:[e.jsxs("div",{style:{marginBottom:10},', 'H==="custnotes"&&e.jsxs("div",{children:[e.jsx("div",{style:{...Ke,marginBottom:12},children:e.jsx("div",{ref:G=>{G&&window._gcJobNotesTab&&window._gcJobNotesTab.paint(G,j.id,"tab")}},"gcnt-"+j.id)}),e.jsxs("div",{style:{marginBottom:10},', 'tab page')
a = src.index('e.jsxs("div",{style:{...Ke,gridColumn:"span 2",borderLeft:"3px solid #7c3aed"},children:[e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6},children:[e.jsx("b",{style:{fontSize:13},children:"📝 Customer Notes"})') if 'children:"📝 Customer Notes"}),e.jsx("button"' in src else -1
if a >= 0:
    end = 'No customer notes yet — click Edit Notes to add wants, needs, preferences"})]})'; b = src.index(end, a) + len(end); assert b - a < 1400, b - a
    src = src[:a] + 'e.jsx("div",{style:{...Ke,gridColumn:"span 2"},children:e.jsx("div",{ref:G=>{G&&window._gcJobNotesTab&&window._gcJobNotesTab.paint(G,j.id,"card",()=>_("custnotes"))}},"gcnc-"+j.id)})' + src[b:]; did.append('overview card')
# word-for-word copies
def both(fn, old, new, what):
    global src
    p = os.path.join(H, fn); t = open(p, encoding='utf-8').read(); t2 = once(t, old, new, fn + ' ' + what)
    if t2 != t: open(p, 'w', encoding='utf-8').write(t2)
    src = once(src, old, new, what)
both('jobmore.js', "var TABS = ['overview', 'schedule',", "var TABS = ['overview', 'custnotes', 'schedule',", 'TABS')
both('jobupdates.js', "  lines(p.customerNotes, 'customerNotes', 'Customer Notes');\n", """  lines(p.customerNotes, 'customerNotes', 'Customer Notes');
  /* patch JOBNOTESTAB: what was typed on the lead this job came from (the same words once) */
  var had = {}, wk = function(v){ return low(v).replace(/^\\[[^\\]]*\\]\\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim(); }; out.forEach(function(x){ had[wk(x.text)] = 1; });
  arr(W._crm && W._crm.leads).filter(function(l){ return l && !l.deleted && (s(l.id) === s(p.leadId || p.fromLeadId) && s(l.id) || s(l.projectId) === s(pid) || s(l.convertedTo) === s(pid)); }).slice(0, 2).forEach(function(l){
    var n0 = out.length; lines(l.notes, 'leadNotes', 'Lead notes');
    arr(l.activity).forEach(function(x){ if (x && /^note$/i.test(s(x.type)) && s(x.text)) add({ src: 'leadNotes', kind: 'note', label: 'Lead notes', by: nameOf(x.by), text: s(x.text), w: stamp(x.at) }); });
    for (var i = n0; i < out.length; i++) { var k = wk(out[i].text); if (had[k]) { out.splice(i--, 1); } else had[k] = 1; }
  });
""", 'lead notes')
both('jobupdates.js', "W._gcJobUpdates = { open: open, close: close, items: function(pid){ return items(pid); }, post: post };", "W._gcJobUpdates = { open: open, close: close, items: function(pid, sync){ return items(pid, sync === true); }, post: post };", 'items sync')
both('jobnotes_block.js', "  if (p) { add(p.notes); add(p.scope || p.description, 'Description:'); }\n  if (l) { add(l.notes); add(l.scope, 'Description:'); }\n",
 "  var said = function(v){ return arr(v).filter(function(u){ return u && !u.id && !u.plan && s(u.text); }); };   /* patch JOBNOTESTAB: what people posted on the job (an automation's line has an id) */\n  if (p) { add(p.notes); add(said(p.updates)); add(p.customerNotes); add(p.scope || p.description, 'Description:'); }\n  if (l) { add(l.notes); add(arr(l.activity).filter(function(x){ return x && s(x.type) === 'note'; })); add(l.scope, 'Description:'); }\n", 'estimate notes')
if did: open(path, 'w', encoding='utf-8').write(src); print('JOBNOTESTAB: patched', ', '.join(did))
else: print('JOBNOTESTAB: already patched')
