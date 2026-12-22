#!/usr/bin/env python3
"""patch SUBARCH (12/22, overnight button test): "🗑 Delete Sub" wiped a sub for good, and everyone who could open a sub saw it, Superintendents too.
Owner rule: archive, never delete. Now it is "🗄 Archive sub", for the office and admins only; the whole record is kept in gc_sub_merges (the same archive
the merged duplicates use) and the Subs page has "🗄 Archived subs" with ↩ Put back. Run twice = already patched."""
import os
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); MARK = '/* patch SUBARCH */'
E = [
 ('e.jsx("button",{style:{...ot,fontSize:13,padding:"6px 14px",fontWeight:600,color:u.red},onClick:()=>{window._gcFoAsk("Delete sub "+E.name+"?","🗑 Delete").then(_y=>{_y&&(function(){try{if(window._gcTombstone){window._gcTombstone("subs",H);window._gcTombstone("vendors",H);}}catch(_te){}La(z=>z.filter(De=>De.id!==H)),_(null),Z(null),se("Sub deleted")})()})},children:"🗑 Delete Sub"})',
  MARK + 'window._gcSubMerge&&window._gcSubMerge.canArchive&&window._gcSubMerge.canArchive()&&e.jsx("button",{style:{...ot,fontSize:13,padding:"6px 14px",fontWeight:600,color:u.red},onClick:()=>{window._gcFoAsk("Archive "+E.name+"? They come off the Subs list. Everything is kept, and you can put them back from Archived subs on the Subs page.","🗄 Archive").then(_y=>{_y&&window._gcSubMerge.archiveSub(H)&&(_(null),Z(null),se("🗄 Sub archived"))})},children:"🗄 Archive sub"})'),
 ("var x = v.merges[id], y = STORE.merges[id]; if (!x) return;\n", "var x = v.merges[id], y = STORE.merges[id]; if (!x) return;\n    if (x.archived && y && y.archived) { if (lastAt(x) > lastAt(y)) STORE.merges[id] = x; return; }   " + MARK + "\n"),
 ("function cardsHtml(){ try { if (!staff()) return ''; var L = review(); if (!L.length) return ''; return '<div data-gcsm-cards>'",
  MARK + """
function lastAt(x){ return s(x.undone && x.undone.at) > s(x.at) ? s(x.undone.at) : s(x.at); }
var ARCHOPEN = false;
function archiveSub(id){
  if (!staff()) return false; id = s(id); var r = byId(crmList(), id); if (!r) return false;
  STORE.merges[id] = { dup: r, mainId: '', archived: true, at: nowIso(), by: me(), why: 'archived by hand' }; saveStore();
  try { W._gcTombstone('subs', id); W._gcTombstone('vendors', id); } catch (e) { warn(e); }
  setList(function(prev){ return arr(prev).filter(function(p){ return !(p && s(p.id) === id); }); }); pushList(); later(repaint, 300); return true;
}
function restoreSub(id){
  if (!staff()) return Promise.resolve(false); id = s(id);
  return loadStore().then(function(){
    var e = STORE.merges[id]; if (!e || !e.archived || e.undone || !e.dup) return false;
    var at = nowIso(), r = Object.assign({}, e.dup, { updatedAt: at }); STORE.merges[id] = Object.assign({}, e, { undone: { at: at, by: me() } });
    var put = function(){ try { W._gcClearTombstone('vendors', id); W._gcClearTombstone('subs', id); } catch (x) { warn(x); } setList(function(prev){ prev = arr(prev); return prev.some(function(p){ return p && s(p.id) === id; }) ? prev : prev.concat([r]); }); pushList(); };
    put(); saveStore();
    [3000, 8000, 15000, 40000].forEach(function(ms){ later(function(){ var n = STORE.merges[id]; if (n && n.undone && n.undone.at === at && !byId(crmList(), id)) { put(); later(repaint, 300); } }, ms); });   /* an older copy (a delete mark from another tab) must not take it off again */
    toast('↩ ' + nameOf(r) + ' is back on the Subs list.'); later(repaint, 300); return true;
  });
}
function archivedList(){ return Object.keys(STORE.merges).map(function(id){ return Object.assign({ id: id }, STORE.merges[id]); }).filter(function(e){ return e.archived && !e.undone && e.dup; }).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; }); }
function archHtml(){ var A = archivedList(); if (!A.length) return '';
  return '<div data-gcsm-arch><button type="button" class="gcsm-b n" data-gcsm-archopen="1">🗄 Archived subs (' + A.length + ')</button>' + (ARCHOPEN ? A.map(function(e){ return '<div class="gcsm-card"><b>' + esc(nameOf(e.dup)) + '</b> <span class="gcsm-m">archived ' + esc(day(e.at)) + (e.by ? ' by ' + esc(e.by) : '') + '</span> <button type="button" class="gcsm-b" data-gcsm-putback="' + esc(e.id) + '">↩ Put back</button></div>'; }).join('') : '') + '</div>'; }
function cardsHtml(){ try { if (!staff()) return ''; var L = review(), AH = archHtml(); if (!L.length) return AH; return AH + '<div data-gcsm-cards>'"""),
 ("  b = t.closest('[data-gcsm-vis]'); if (b) { ev.preventDefault(); staffOnly(", "  b = t.closest('[data-gcsm-archopen]'); if (b) { ev.preventDefault(); ARCHOPEN = !ARCHOPEN; repaint(); return; }   " + MARK + "\n  b = t.closest('[data-gcsm-putback]'); if (b) { ev.preventDefault(); b.disabled = true; restoreSub(b.getAttribute('data-gcsm-putback')); return; }\n  b = t.closest('[data-gcsm-vis]'); if (b) { ev.preventDefault(); staffOnly("),
 ("W._gcSubMerge = { run: run,", "W._gcSubMerge = { canArchive: staff, archiveSub: archiveSub, restoreSub: restoreSub, archivedList: archivedList, run: run,"),
]
t = open(P, encoding='utf-8', newline='').read()
if MARK in t: print('SUBARCH already patched')
else:
    for a, b in E:
        assert t.count(a) == 1, (t.count(a), a[:90]); t = t.replace(a, b)
    open(P, 'w', encoding='utf-8', newline='').write(t); print('SUBARCH patched')
