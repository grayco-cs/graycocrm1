#!/usr/bin/env python3
"""NOTETAIL: typing on at the end of a line that is already in a job's notes no longer makes a part of the text appear twice.
A note typed in steps ("Call at nine", then " and bring the keys") was kept as an entry of only the last piece. No whole line was equal
to that piece, so each time two copies of the job were joined it was put under the notes again. Now the entry is the whole line, it
remembers what the line said before, and a copy that still has the shorter line gets the longer one in its place. Page and
tools/pmjan_block.js in step. Idempotent."""
import sys, os
root = sys.argv[1] if len(sys.argv) > 1 else '.'
if root.endswith('index.html'): root = os.path.dirname(root) or '.'
R = [
("""/* a job's notes changed from prev to next by a person (the job writer, the disk's edit stamp): the added text is an entry; an entry
""", """/* patch NOTETAIL: the lines of was in notes, replaced by t (null: they are not there) */
function swapLines(notes, was, t){ var N = s(notes).split('\\n'), W1 = lines(was), i, j; if (!W1.length) return null; for (i = 0; i + W1.length <= N.length; i++) { for (j = 0; j < W1.length && N[i + j].replace(/\\r/g, '').trim() === W1[j]; j++); if (j === W1.length) { N.splice(i, j, noteTxt(t)); return N.join('\\n'); } } return null; }
/* a job's notes changed from prev to next by a person (the job writer, the disk's edit stamp): the added text is an entry; an entry
"""),
("""    var list = arr(rec.noteAdds).slice(), ch = false;
    list = list.map(""", """    var list = arr(rec.noteAdds).slice(), ch = false, was = '', tail = next.slice(prev.length);
    if (prev && next.indexOf(prev) === 0 && noteTxt(tail) && !/\\n\\s*$/.test(prev) && !/^[ \\t\\r]*\\n/.test(tail)) {   /* patch NOTETAIL: typed on at the end of the last line */
      var i0 = prev.lastIndexOf('\\n') + 1; was = noteTxt(prev.slice(i0)); var full = noteTxt(next.slice(i0)), own = false;
      if (was) { list = list.map(function(e){ if (own || !e || e.removed || !e.t || s(e.by) !== s(by) || lines(e.t).pop() !== was || !(Date.parse(at) - Date.parse(s(e.editedAt || e.at)) < 90000)) return e; own = ch = true;   /* still typing: the same entry */ return Object.assign({}, e, { t: (lines(e.t).slice(0, -1).concat([full]).join('\\n')).slice(0, 4000), was: arr(e.was).concat([e.t]).slice(-6), editedAt: at }); });
        if (own) was = ''; tail = own ? '' : full; }
    }
    list = list.map("""),
("""    var add = next.indexOf(prev) === 0 ? noteTxt(next.slice(prev.length)) : '';
""", """    var add = next.indexOf(prev) === 0 ? noteTxt(tail) : '';
"""),
("""      list.push({ id: 'NA_' + Date.parse(at).toString(36) + Math.random().toString(36).slice(2, 7), t: add.slice(0, 4000), at: at, by: s(by) }); ch = true;
""", """      var ne = { id: 'NA_' + Date.parse(at).toString(36) + Math.random().toString(36).slice(2, 7), t: add.slice(0, 4000), at: at, by: s(by) }; if (was) { ne.was = [was]; list.forEach(function(e){ if (e && e.removedAt === at && e.t && lines(e.t).pop() === was) ne.was = arr(e.was).concat(ne.was).slice(-6); }); } list.push(ne); ch = true;
"""),
("""o.notes = miss.reduce(function(n, e){ return (noteTxt(n) ?""", """o.notes = miss.reduce(function(n, e){ for (var w = arr(e.was).length - 1; w >= 0; w--) { var sw = swapLines(n, e.was[w], e.t); if (sw !== null) return sw; } return (noteTxt(n) ?"""),
]
bad = 0
for f in ('index.html', 'tools/pmjan_block.js'):
    p = os.path.join(root, f)
    if not os.path.exists(p): continue
    s = open(p, encoding='utf-8', newline='').read()
    if 'patch NOTETAIL' in s: print(f, 'already patched'); continue
    miss = [(s.count(a), a[:90]) for a, b in R if s.count(a) != 1]
    if miss: print(f, 'anchor not found', miss); bad = 1; continue
    for a, b in R: s = s.replace(a, b)
    open(p, 'w', encoding='utf-8', newline='').write(s); print(f, 'patched')
sys.exit(bad)
