#!/usr/bin/env python3
"""patch LOSTKEEP (12/22, press-everything test): "🗑 Delete All Lost" removed every lost job for good ("This CANNOT be undone"). The rule is archive,
never purge: it is now "🗄 Archive all lost" — the jobs leave the list and stay in the CRM (archived, archivedWhy 'lost', the status they had is kept).
Also the last two browser pop-ups on staff screens the crawl met: a schedule item's Delete, and "Create pay stubs". Run twice = already patched."""
import glob, os
H = os.path.dirname(os.path.abspath(__file__))
def cut(t, a, b):
    i = t.index(a); return t[i:t.index(b, i) + len(b)]
AL = 'kt&&kt.archived===true&&kt.archivedWhy==="lost"&&kt.status==="lost"'
def hide(t):
    """the archived lost jobs are off the Projects list; 🗄 Show archived (N) on the ❌ Lost tab shows them (a status other than lost brings one back)"""
    if '/* LOSTKEEP list */' in t: return t
    a = 'de=(window._gcCoJobs||(x=>x))((!_gcIsOwnerAdmin)?'
    b = "window._gcPmTabs.jobs(Wt,M)/* patch PMTABS: one PM's jobs */:Wt)))/* patch MULTICO: the picked company */"
    c = 'children:["🗄 Archive all lost (",ve,")"]}),'
    d = '[Ee==="lost"&&ve>0&&e.jsxs("button"'
    for x in (a, b, c, d): assert t.count(x) == 1, (t.count(x), x)
    t = t.replace(a, 'de0=(window._gcCoJobs||(x=>x))((!_gcIsOwnerAdmin)?').replace(b, b + ',_la=de0.filter(kt=>' + AL + ').length,de=window.__gcLostArch?de0:de0.filter(kt=>!(' + AL + '))/* LOSTKEEP list */')
    t = t.replace(d, '[Ee==="lost"&&ve>0&&!window.__gcLostArch&&e.jsxs("button"')
    return t.replace(c, c + 'Ee==="lost"&&_la>0&&e.jsx("button",{style:{...ht,fontSize:11},onClick:()=>{window.__gcLostArch=!window.__gcLostArch;Je("all");setTimeout(()=>Je("lost"),0)},children:window.__gcLostArch?"Hide archived":"🗄 Show archived ("+_la+")"}),')
def page(t):
    if '/* patch LOSTKEEP */' in t: return hide(t), False
    old = cut(t, 'var _c1=confirm(`Delete ALL ${ve} lost jobs?', '["🗑 Delete All Lost (",ve,")"]')
    assert len(old) < 1400 and old.count('Wn(j=>j.filter(kt=>kt.status!=="lost"))') == 1
    new = ('window._gcFoAsk("Archive all "+ve+" lost jobs?  They leave this list and stay in the CRM. Nothing is deleted.","🗄 Archive them").then(_y=>{if(!_y)return;/* patch LOSTKEEP */'
      'try{if(window._gcSnapshotProjectsBackup)window._gcSnapshotProjectsBackup();}catch(_e){}const _at=new Date().toISOString();let _by="";try{_by=(window._gcMeNow&&window._gcMeNow.name)||"";}catch(_e){}'
      'try{window._gcManualNow&&window._gcManualNow("archive lost jobs");}catch(_e){}'
      'Wn(j=>j.map(kt=>kt&&kt.status==="lost"&&kt.archived!==true?Object.assign({},kt,{archived:!0,archivedAt:_at,archivedBy:_by,archivedWhy:"lost",updatedAt:_at,savedAt:_at}):kt)),se(`🗄 ${ve} lost jobs archived`)})},'
      'children:["🗄 Archive all lost (",ve,")"]')
    t = t.replace(old, new)
    a = 'else confirm("Delete this item?")&&((window._gcxDel&&window._gcxDel("schedule",H.id),rn(F=>F.filter(xe=>xe.id!==H.id))),se("Deleted"));'
    assert t.count(a) == 1
    return hide(t.replace(a, 'else window._gcFoAsk("Delete this item?","🗑 Delete").then(_y=>{_y&&((window._gcxDel&&window._gcxDel("schedule",H.id),rn(F=>F.filter(xe=>xe.id!==H.id))),se("Deleted"))});')), True
A = "if (!confirm('Create pay stubs for every approved payroll run that does not have them yet?\\n\\nThis only saves stubs. Nothing is sent.')) return; b.disabled = true; return W._gcPayIssueStubs().then(function(){ b.disabled = false; load(box, all); }); }"
B = "return W._gcFoAsk('Create pay stubs for every approved payroll run that does not have them yet?\\n\\nThis only saves stubs. Nothing is sent.', 'Create them').then(function(_y){ if (!_y) return; b.disabled = true; return W._gcPayIssueStubs().then(function(){ b.disabled = false; load(box, all); }); }); }"
for f in [os.path.join(H, '..', 'index.html')] + sorted(glob.glob(os.path.join(H, '*.js'))):
    o = t = open(f, encoding='utf-8').read(); n = os.path.basename(f)
    if n == 'index.html': t, _ = page(t)
    if A in t: t = t.replace(A, B)
    if n == 'index.html': assert B in t, 'pay stubs anchor'
    if t != o: open(f, 'w', encoding='utf-8').write(t); print('LOSTKEEP patched', n)
    elif n == 'index.html': print('LOSTKEEP already patched', n)
