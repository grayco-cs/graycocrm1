#!/usr/bin/env python3
"""Idempotent patch REDFIX (r101 red tests, owner: "every known problem fixed").

A sub's FILE LIST no longer churns when an older copy of the sub wins a sync (the open follow-up behind COIAGAIN).
  The cause (seen in test_COIAGAIN step 4, about 1 run in 3): the sub portal files a new COI onto a sub (the cloud's copy now has it);
  a desk re-saves ITS copy of that sub a moment later (housekeeping on its stale copy, freshly stamped) — the newer stamp wins the
  whole record, or the three-way merge reads "the desk's copy lacks the file the base had" as a deletion — and the new file is gone
  from the sub on that desk (and from the cloud on its next push), until the paper is filed again; the COI card came and went.
  Now, where two copies of a sub meet (subs / vendors, the union merge every pull and push goes through — the same wrapper that keeps
  the read / rejected marks, patch COIAPPR), a file either copy has stays on the merged sub, unless someone removed it on purpose:
  the sub editor's ✕ (the one way a person removes a sub's file) now leaves a small note on the sub (filesGone: the file's key + who
  + when), and a file named there is never brought back. Nothing is deleted by this patch; it only stops files being lost.
Every MARK sits inside a JS comment. Anchors must each occur exactly once.
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
t = open(p, encoding='utf-8').read(); orig = t


def once(s, old, new):
    assert s.count(old) == 1, ('REDFIX: anchor count != 1', old[:90], s.count(old))
    return s.replace(old, new)


# 1. the sub editor's ✕ on a file: removed on purpose → noted on the sub (filesGone), so a merge never brings it back
OLD1 = 'onClick:function(){La(function(prev){return prev.map(function(x){if(x.id!==H)return x;return Object.assign({},x,{files:(x.files||[]).filter(function(_,idx){return idx!==fi})})})});se("File removed")}'
NEW1 = 'onClick:function(){La(function(prev){return prev.map(function(x){if(x.id!==H)return x;var _gone=(x.files||[])[fi];return Object.assign({},x,{files:(x.files||[]).filter(function(_,idx){return idx!==fi})},window._gcSubFileGone?{filesGone:window._gcSubFileGone(x.filesGone,_gone)}:{})})});se("File removed")}/* REDFIX: removed on purpose — noted */'
if NEW1 not in t:
    t = once(t, OLD1, NEW1)

# 2. COIAPPR's union-merge wrapper (subs / vendors): + keep every file either copy has (not the ones removed on purpose)
OLD2 = """    try { return keepRead(out, readMarks([a, b])); } catch (e) { warn(e); return out; }
  };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcCoiRead = true; W._gcUnionMerge = w;"""
NEW2 = """    try { out = keepFiles(out, [a, b]); } catch (e) { warn(e); }   /* patch REDFIX */
    try { return keepRead(out, readMarks([a, b])); } catch (e) { warn(e); return out; }
  };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcCoiRead = true; W._gcUnionMerge = w;"""
if NEW2 not in t:
    t = once(t, OLD2, NEW2)

OLD3 = """var SUBKEYS = { subs: 1, vendors: 1 };
function wrapUnion(){
  var f = W._gcUnionMerge; if (typeof f !== 'function' || f.__gcCoiRead) return;"""
NEW3 = """var SUBKEYS = { subs: 1, vendors: 1 };
/* patch REDFIX: a sub's file list does not churn. When two copies of a sub meet, a file either copy has stays on the merged sub —
   an older copy that wins (newer stamp, stale files: a desk re-saving its copy just after the sub portal filed a paper) no longer
   drops it — unless it was removed on purpose (the sub editor's ✕ notes it in filesGone). Never removes anything itself. */
function goneKey(f){ return f && typeof f === 'object' ? (s(f.ref) || (f.id != null && f.id !== '' ? 'i:' + s(f.id) : '') || ('n:' + low(f.name) + '|' + s(f.size) + '|' + s(f.uploaded || f.uploadedAt || f.date))) : ''; }
W._gcSubFileGone = function(list, f){ var k = goneKey(f), l = arr(list).filter(function(g){ return g && g.k; }); if (!k || l.some(function(g){ return g.k === k; })) return l; var by = ''; try { by = s((W._gcMe && W._gcMe().name) || (W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email())); } catch (e) {} return l.concat([{ k: k, name: s(f && f.name).slice(0, 120), at: new Date().toISOString(), by: by }]).slice(-200); };
function keepFiles(out, lists){
  if (!Array.isArray(out)) return out;
  var copies = {};
  lists.forEach(function(l){ arr(l).forEach(function(r){ if (r && typeof r === 'object' && r.id != null && Array.isArray(r.files)) (copies[s(r.id)] = copies[s(r.id)] || []).push(r); }); });
  var res = null;
  for (var i = 0; i < out.length; i++) {
    var r = out[i]; if (!r || typeof r !== 'object' || r.id == null) continue;
    var cs = copies[s(r.id)]; if (!cs || !cs.length) continue;
    var gone = {}, goneL = arr(r.filesGone).slice();
    goneL.forEach(function(g){ if (g && g.k) gone[g.k] = 1; });
    cs.forEach(function(c){ arr(c.filesGone).forEach(function(g){ if (g && g.k && !gone[g.k]) { gone[g.k] = 1; goneL.push(g); } }); });
    var have = {}; arr(r.files).forEach(function(f){ var k = goneKey(f); if (k) have[k] = 1; });
    var add = [];
    cs.forEach(function(c){ if (c === r) return; c.files.forEach(function(f){ var k = goneKey(f); if (!k || have[k] || gone[k]) return; have[k] = 1; add.push(f); }); });
    var gch = goneL.length !== arr(r.filesGone).length;
    if (!add.length && !gch) continue;
    res = res || out.slice();
    var y = Object.assign({}, r, { files: arr(r.files).concat(add) }); if (gch) y.filesGone = goneL;
    res[i] = y;
  }
  return res || out;
}
W._gcSubKeepFiles = keepFiles;   /* tests */
function wrapUnion(){
  var f = W._gcUnionMerge; if (typeof f !== 'function' || f.__gcCoiRead) return;"""
if NEW3 not in t:
    t = once(t, OLD3, NEW3)

if t != orig:
    open(p, 'w', encoding='utf-8').write(t)
    print('REDFIX: patched')
else:
    print('REDFIX: already patched')
