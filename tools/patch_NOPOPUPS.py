#!/usr/bin/env python3
"""patch NOPOPUPS (overnight press-everything test 12/22): the browser pop-ups a person really meets (delete an estimate / invoice / document /
contract / claim, clear a schedule, new template, new bid portal, finish a job that still has a balance) are now the CRM's own sheet
(_gcFoAsk / _gcFoPrompt). A browser pop-up freezes the whole page and an iPhone app can hide it. Idempotent; leadscon_tail.js copy too."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); page = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
Y = '.then(function(_y){'
SNOW = ('''  if (a === 'snow') { if (!W.confirm('❄️ Start a snow event? Every customer on the priority list gets a To-Do (in order) and a "We\\'re on our way" portal post (on ✅ Approvals).')) return; return fn({ action: 'snow-event' }).then(function(j){''',
  '''  if (a === 'snow') return W._gcFoAsk('❄️ Start a snow event? Every customer on the priority list gets a To-Do (in order) and a "We\\'re on our way" portal post (on ✅ Approvals).', '❄️ Start it').then(function(_y){ if (!_y) return; return fn({ action: 'snow-event' }).then(function(j){''')
SNOW2 = ("+ (j && j.posts) + ' portal posts on ✅ Approvals'); }); }", "+ (j && j.posts || 0) + ' portal posts on ✅ Approvals'); }); });")
SIDE = [("      var name = s(W.prompt('Company or portal name:', '')); if (!name) return;\n", "      W._gcFoPrompt('Company or portal name:', '', 'Add').then(function(_n){ var name = s(_n); if (!name) return;   /* patch NOPOPUPS */\n"),
        ("Math.max(ST.ui.lim || 50, ST.items.length); persist(); el.__force = true; redraw();\n    }\n    else if (t.hasAttribute('data-ol-imp'))", "Math.max(ST.ui.lim || 50, ST.items.length); persist(); el.__force = true; redraw(); });\n    }\n    else if (t.hasAttribute('data-ol-imp'))")]
E = SIDE + [SNOW, SNOW2, ("'❄️ Snow event: ' + (j && j.todos) + ' To-Dos, '", "'❄️ Snow event: ' + (j && j.todos || 0) + ' To-Dos, '"),
 # estimates
 ("onClick:()=>{confirm('Delete estimate \"'+T.name+'\"? This cannot be undone.')&&(window._gcDeleteEstimate?window._gcDeleteEstimate(T.id):(window._gcxDel&&window._gcxDel(\"estimates\",T.id),ga(L=>L.filter(Y=>Y.id!==T.id))))}",
  "onClick:()=>{window._gcFoAsk('Delete estimate \"'+T.name+'\"?','🗑 Delete').then(_y=>{_y&&(window._gcDeleteEstimate?window._gcDeleteEstimate(T.id):(window._gcxDel&&window._gcxDel(\"estimates\",T.id),ga(L=>L.filter(Y=>Y.id!==T.id))))})}"),
 ('onClick:function(){var _name=prompt("New blank template name:","Custom Template");if(!_name)return;', 'onClick:function(){window._gcFoPrompt("New blank template name:","Custom Template","Create").then(function(_name){if(!_name)return;'),
 ('se("New template created — add items in editor")},children:"+ New Template"', 'se("New template created — add items in editor")})},children:"+ New Template"'),
 ("function delCur(){\n  var rec = curRec();\n  if (!rec) { if (confirm('Clear this unsaved estimate?')) { try { W.clearAll(); var n = D.getElementById('ej-name'); if (n) n.value = ''; } catch (e) {} toList(); } return; }\n  if (!confirm('Delete estimate \"' + (rec.name || rec.num || 'estimate') + '\"? Everyone stops seeing it (Admin → Recently deleted can bring it back).')) return;\n",
  "function delCur(ok){\n  var rec = curRec();\n  if (ok !== true) { var idA = rec && rec.id; W._gcFoAsk(rec ? 'Delete estimate \"' + (rec.name || rec.num || 'estimate') + '\"? Everyone stops seeing it (Admin → Recently deleted can bring it back).' : 'Clear this unsaved estimate?', rec ? '🗑 Delete' : 'Clear it').then(function(_y){ var r2 = curRec(); if (_y && (r2 && r2.id) === idA) delCur(true); }); return; }   /* patch NOPOPUPS */\n  if (!rec) { try { W.clearAll(); var n = D.getElementById('ej-name'); if (n) n.value = ''; } catch (e) {} toList(); return; }\n"),
 ("function delId(id){\n  var e = allEsts()", "function delId(id, ok){\n  var e = allEsts()"),
 ("  if (!confirm('Delete estimate \"' + (e.name || e.num || 'estimate') + '\"?\\n\\nIt goes to Admin → Recently deleted, where it can be brought back for 30 days.')) return;\n",
  "  if (ok !== true) { W._gcFoAsk('Delete estimate \"' + (e.name || e.num || 'estimate') + '\"?\\n\\nIt goes to Admin → Recently deleted, where it can be brought back for 30 days.', '🗑 Delete')" + Y + " if (_y) delId(id, true); }); return; }   /* patch NOPOPUPS */\n"),
 # schedule
 ('if(!window.confirm("Delete ALL "+_cnt+" schedule entries for "+(_jp.name||"this job")+"?  They are archived: kept, off the schedule."))return;const _at=',
  'window._gcFoAsk("Take all "+_cnt+" schedule entries for "+(_jp.name||"this job")+" off the schedule?  They are archived, not lost.","🗑 Delete from schedule").then(function(_y){if(!_y)return;const _at='),
 ('se("🗑 Removed "+_cnt+" schedule items for "+(_jp.name||"this job")+" (archived)");},children:"🗑 Delete This Job from Schedule"', 'se("🗑 Removed "+_cnt+" schedule items for "+(_jp.name||"this job")+" (archived)");})},children:"🗑 Delete This Job from Schedule"'),
 # invoice row
 ('onClick: () => { if(!window.confirm("Delete this invoice? This removes it for everyone.")) return; try{ if(window._gcTombstoneInv) window._gcTombstoneInv(inv.id); }catch(e){} setInvoices((p) => p.filter((i) => i.id !== inv.id)); }',
  'onClick: () => { window._gcFoAsk("Delete this invoice? This removes it for everyone.", "🗑 Delete").then((_y) => { if(!_y) return; try{ if(window._gcTombstoneInv) window._gcTombstoneInv(inv.id); }catch(e){} setInvoices((p) => p.filter((i) => i.id !== inv.id)); }); }'),
 ('window._cjMarkComplete=function(pid,owed,silent){\n  if(owed>0&&!silent){if(!window.confirm("This job still shows a balance of $"+owed.toLocaleString()+". Mark it completed anyway?"))return;}',
  'window._cjMarkComplete=function(pid,owed,silent,ok){\n  if(owed>0&&!silent&&ok!==true){window._gcFoAsk("This job still shows a balance of $"+owed.toLocaleString()+". Mark it completed anyway?","Mark completed").then(function(_y){if(_y)window._cjMarkComplete(pid,owed,silent,true);});return;}'),
 ('window._delDoc=function(pid,docId,cb){\n  if(!window.confirm("Remove this document from the job? (It stays in your Document Library.)"))return;',
  'window._delDoc=function(pid,docId,cb,ok){\n  if(ok!==true){window._gcFoAsk("Remove this document from the job? (It stays in your Document Library.)","🗑 Remove").then(function(_y){if(_y)window._delDoc(pid,docId,cb,true);});return;}'),
 ('window._mcDelMaint=function(id){if(!window.confirm("Delete this maintenance contract?"))return;', 'window._mcDelMaint=function(id,ok){if(ok!==true){window._gcFoAsk("Delete this maintenance contract?","🗑 Delete").then(function(_y){if(_y)window._mcDelMaint(id,true);});return;}'),
 ('window._mcDelClaim=function(id){if(!window.confirm("Delete this claim?"))return;', 'window._mcDelClaim=function(id,ok){if(ok!==true){window._gcFoAsk("Delete this claim?","🗑 Delete").then(function(_y){if(_y)window._mcDelClaim(id,true);});return;}'),
]
def close(t, i):
    """index of the bracket that closes the one at t[i] (skips quotes and template strings)"""
    d = 0; q = ''
    while i < len(t):
        c = t[i]
        if q:
            if c == '\\': i += 1
            elif c == q: q = ''
            elif q == '`' and t[i:i+2] == '${': i = close(t, i + 1)
        elif c in '"\'`': q = c
        elif c in '([{': d += 1
        elif c in ')]}':
            d -= 1
            if d == 0: return i
        i += 1
    raise SystemExit('NOPOPUPS: no closing bracket')
def sheets(t):
    """the main bundle's  ()=>{ ... confirm(MSG)&&(DO) }  -> the same DO after a yes on the CRM's sheet (only where DO ends the click)"""
    n = 0; at = 0
    while True:
        i = t.find('confirm(', at)
        if i < 0: return t, n
        at = i + 8
        if t[i-1] not in '{;}' or t.count('\n', max(0, i - 20000), i) > 60: continue
        e = close(t, i + 7)
        if t[e+1:e+4] != '&&(': continue
        f = close(t, e + 3)
        while t[f+1:f+2] == '(': f = close(t, f + 1)
        if t[f+1:f+2] != '}': continue
        msg, do = t[i+8:e], t[e+3:f+1]; low = msg.lower()
        yes = '🗑 Delete' if 'delet' in low else '🗑 Remove' if 'remov' in low else 'Yes'
        t = t[:i] + 'window._gcFoAsk(' + msg + ',"' + yes + '").then(_y=>{_y&&' + do + '})' + t[f+1:]; n += 1
def run(p, pairs, block=''):
    t = o = open(p, encoding='utf-8').read()
    for a, b in pairs:
        if b in t: continue
        assert t.count(a) == 1, (os.path.basename(p), t.count(a), a[:90]); t = t.replace(a, b)
    if block:
        t, n = sheets(t); print('NOPOPUPS more delete questions on the sheet:', n)
    if block and block not in t:
        i = t.find('/* patch NOPOPUPS: _gcFoPrompt('); j = t.find('</script>', i)   # an older cut of the block: replaced
        if i >= 0: t = t[:i] + block + t[j:]
    if block and block not in t: t = t.rstrip('\n') + '\n<script>\n' + block + '</script>\n'
    if t != o: open(p, 'w', encoding='utf-8').write(t); print('NOPOPUPS', os.path.basename(p), 'patched')
    else: print('NOPOPUPS', os.path.basename(p), 'already patched')
run(page, E, open(os.path.join(HERE, 'foprompt_block.js'), encoding='utf-8').read())
# the copy is an older cut of the block (no LEADS100 line): same change, its own second half
run(os.path.join(HERE, 'leadscon_tail.js'), [SIDE[0], ("ST.ui.open[id] = true; persist(); el.__force = true; redraw();\n    }\n    else if (t.hasAttribute('data-ol-imp'))", "ST.ui.open[id] = true; persist(); el.__force = true; redraw(); });\n    }\n    else if (t.hasAttribute('data-ol-imp'))")])
run(os.path.join(HERE, 'mainttab.js'), [SNOW, SNOW2, ("'❄️ Snow event: ' + (j && j.todos) + ' To-Dos, '", "'❄️ Snow event: ' + (j && j.todos || 0) + ' To-Dos, '")])
