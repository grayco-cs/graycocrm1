#!/usr/bin/env python3
"""patch DELLIST (owner 12/23: "if anything is auto deleted or manually deleted like a job … it stays in CRM for a month as got deleted and we can see what it is,
why it did it … and can restore").   Run twice = already patched.
1. tools/keepdel.js again, word for word: the one list of everything deleted (jobs and leads too, and what the CRM's own clean-ups take off), with who, why, search and
   Restore, for admins and the office. Nothing is purged.
2. The shared delete list (gc_tombstones, and the older gc_deleted_* lists) lets go of a mark once a person brought the record back. Before, the mark stayed in the cloud
   for good: the CRM showed the restored job, but the servers (customer portal, bid site, texts) still read it as deleted. Marks nobody lifted are never dropped."""
import os, re, sys
H = os.path.dirname(os.path.abspath(__file__)); P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(H, '..', 'index.html')
js = open(os.path.join(H, 'keepdel.js'), encoding='utf-8').read(); B = '<script id="gc-patch-keepdel">\n' + js + '</script>\n'
t = open(P, encoding='utf-8', newline='').read(); t0 = t
def rep(a, b):
    global t
    if b in t: return
    assert t.count(a) == 1, (t.count(a), a[:90]); t = t.replace(a, b)
ms = re.findall(r'<script id="gc-patch-keepdel">\n.*?</script>\n', t, re.S); assert len(ms) == 1
if ms[0] != B: t = t.replace(ms[0], B)
rep("    row('Deleted records', 'What anyone deleted (documents, customers, estimates, invoices, expenses …), kept whole, with Put back.', 'Admin → Data', F('_gcOpenKeptDeletes')),",
    "    row('Recently deleted', 'Everything that was deleted (jobs, leads, customers, invoices, expenses, documents, schedule …): what, when, who, why, and Restore. Kept at least 30 days.', 'Admin → Data', F('_gcOpenKeptDeletes')),")
rep("You can restore it with 💎 → Recover jobs; its bid posting", "You can restore it in ⚙ Admin → Data → Recently deleted; its bid posting")
# the delete lists let go of what a person brought back
rep("/* JOBBTNS */ function saveCL(){", """/* patch DELLIST: a record a person brought back (CL is later than its mark) leaves the shared map; every other mark stays */
function akas(k){ var i = k.indexOf(':'), t = k.slice(0, i), o = [k]; for(var a in ALIAS){ if(ALIAS[a] === t) o.push(a + k.slice(i)); } return o; }   /* an invoice is marked under both names of its list */
function letGo(o){ try{ for(var k in CL){ if(dead(k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1))) continue; akas(k).forEach(function(q){ if(q in o && ts(o[q]) <= ts(CL[k])) delete o[q]; }); } }catch(e){} return o; }
/* JOBBTNS */ function saveCL(){""")
rep("(k in M) && !dead(k.slice(0,i), k.slice(i+1))) o.push(k); }", "(k in M) && !dead(k.slice(0,i), k.slice(i+1))) o.push.apply(o, akas(k)); }   /* DELLIST: both names of the invoice list */")
rep("""    var out = Object.assign({}, (c && typeof c==='object' && !Array.isArray(c)) ? c : {}, M);
    if(JSON.stringify(out) !== JSON.stringify(c)) await postRow(TK, out);""",
"""    var out = letGo(Object.assign({}, (c && typeof c==='object' && !Array.isArray(c)) ? c : {}, M));   /* DELLIST */
    if(JSON.stringify(out) !== JSON.stringify(c)) await postRow(TK, out);""")
rep("(v && typeof v==='object' && !Array.isArray(v)) ? v : {}, M);\n    if(_sc) ST.call(window, changed, 0);",
    "(v && typeof v==='object' && !Array.isArray(v)) ? v : {}, M); letGo(out);   /* DELLIST */\n    if(_sc) ST.call(window, changed, 0);")
rep("function(id){ if(id!=null && !seen[id]){ seen[id] = 1; arr.push(id); } });\n    return Object.assign({}, row, { value: asText ? JSON.stringify(arr) : arr });",
    "function(id){ if(id!=null && !seen[id] && !(CL[LEG_REV[k]+':'+id] && !dead(LEG_REV[k], id))){ seen[id] = 1; arr.push(id); } });   /* DELLIST: not what a person brought back */\n    return Object.assign({}, row, { value: asText ? JSON.stringify(arr) : arr });")
if t == t0: print('DELLIST already patched')
else: open(P, 'w', encoding='utf-8', newline='').write(t); print('DELLIST patched')
