#!/usr/bin/env python3
"""patch DUPGROUP (owner 12/10).

1. "Why so many notifs?" — the 🔗 Possible duplicates list (patch LEADSRC2, the office / admin side panel) showed one card per PAIR:
   one job and three leads at one house made six cards, and the count line / the ⚙ Admin card counted pairs. Now:
     · the pairs are grouped into clusters (union-find over the same rules) — ONE card per cluster: "Keep job F673 “…” (earliest) —
       merge 3 leads into it: <name> 10/22, 10/28, 11/10", a tick beside each (all ticked), "Merge selected", "Not the same" per item
       (remembered for that pair) and "None are the same" for the card;
     · the keeper: a job before a lead, then the earliest;
     · Merge selected = the existing merge, one item at a time into the keeper (archived "merged into", never purged, the history
       kept; a failure never stops the others and the card says which one failed);
     · the count is the number of clusters (the panel, the count line, the ⚙ Admin card — whose ✕ content is the cluster keys);
     · the count line mentions duplicates only when a cluster is new to this person (kept on this computer) — one quiet line,
       never one per pair, never again for a cluster already shown or dismissed.
   The page's copy is tools/leadsrc2_tail.js word for word (test_LEADSRC2 A3): both are changed the same way.
2. Customers (the 🧹 data check's "Possible duplicate customers", owner: "clearly all these are same merge auto if its clear"):
     · the Merge… button's merge ARCHIVES the other record (never purged) and keeps what it moved, for ↩ Undo in 🗑 Archive;
     · exact duplicates (name + phone + address, normalized; no sub / staff; no conflicting job / PO) are merged by themselves when an
       Owner / Admin opens the CRM (once per page load, when the lists arrive — no timer), logged "Auto-merged duplicate: <name>";
     · the list / ⚙ Admin card skip pairs already merged; the Customers page skips archived merged records.
   tools/dupgroup_lead.js and tools/dupgroup_cust.js are the inserted code.

Idempotent: each anchor must be found exactly once; run it again and it prints "already patched".
Usage: python3 tools/patch_DUPGROUP.py [index.html]"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
INDEX = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
TAIL = os.path.join(HERE, 'leadsrc2_tail.js')
MARK = 'patch DUPGROUP'


def rd(p):
    return open(p, encoding='utf-8').read()


def once(t, old, new, tag):
    n = t.count(old)
    if n != 1:
        print('DUPGROUP: anchor found %d times (must be once) in %s: %r' % (n, tag, old[:100]))
        sys.exit(1)
    return t.replace(old, new)


LEAD = rd(os.path.join(HERE, 'dupgroup_lead.js'))
CUST = rd(os.path.join(HERE, 'dupgroup_cust.js'))

# ── LEADSRC2 (index.html's copy and tools/leadsrc2_tail.js, the same edits) ──
L = [
    ('function stampOf(p){ return s(p && (p.updatedAt || p.savedAt)); }\n',
     'function stampOf(p){ return s(p && (p.updatedAt || p.savedAt)); }\nvar DISKQ = Promise.resolve();   /* patch DUPGROUP: the disk writes below, one after another */\n'),
    ("  try {\n    var rd = key === 'projects' && typeof W._gcProjectsRaw === 'function' ? W._gcProjectsRaw() : (typeof W.idbGet === 'function' ? W.idbGet(key) : null);\n    if (!rd || typeof W.idbSet !== 'function') return;\n    Promise.resolve(rd).then(function(all){\n",
     "  try {\n    if (typeof W.idbSet !== 'function') return;\n    /* patch DUPGROUP: one disk write at a time — several records saved together (a card's Merge selected) each read the list and\n       wrote it back, and the last write dropped the others' change */\n    DISKQ = DISKQ.then(function(){ var rd = key === 'projects' && typeof W._gcProjectsRaw === 'function' ? W._gcProjectsRaw() : (typeof W.idbGet === 'function' ? W.idbGet(key) : null);\n    if (!rd) return;\n    return Promise.resolve(rd).then(function(all){\n"),
    ('      return Promise.resolve(W.idbSet(key, next)).then(function(){ try { if (W._supaUpsert) W._supaUpsert(key, next); } catch (e) {} });\n    }).catch(function(){});\n  } catch (e) {}\n}\n',
     '      return Promise.resolve(W.idbSet(key, next)).then(function(){ try { if (W._supaUpsert) W._supaUpsert(key, next); } catch (e) {} });\n    }); }).catch(function(){});\n  } catch (e) {}\n}\n'),
    (" · 🔗 Possible duplicates: pairs already in the CRM (never merged by themselves) — one tap Merge (the earliest is kept).\n",
     " · 🔗 Possible duplicates: already in the CRM (never merged by themselves) — ONE card per cluster (patch DUPGROUP): the job is kept\n"
     "       (else the earliest), a tick per record, Merge selected, Not the same per record, None are the same.\n"),
    ("function mergedLately(){\n", LEAD + "function mergedLately(){\n"),
    ("'#gc-ls2-bar button{border:1px solid #cbd5e1;background:#fff;border-radius:7px;padding:5px 10px;font-weight:700;cursor:pointer;min-height:32px}';",
     "'#gc-ls2-bar button{border:1px solid #cbd5e1;background:#fff;border-radius:7px;padding:5px 10px;font-weight:700;cursor:pointer;min-height:32px}' +\n"
     "    '.gcls2-it{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;border-top:1px solid #f1f5f9;margin-top:6px;padding-top:4px}.gcls2-it label{cursor:pointer;flex:1 1 220px;min-width:0}' +\n"
     "    '.gcls2-it input{width:18px;height:18px;vertical-align:middle}.gcls2-b.sm{min-height:32px;padding:5px 10px;margin:0}';   /* patch DUPGROUP */"),
    ("css(); var old = D.getElementById('gc-ls2-panel'); if (old) old.remove();",
     "css(); var old = D.getElementById('gc-ls2-panel'); if (old) old.remove(); DGFAIL = {};   /* patch DUPGROUP */"),
    ("    C = confirmItems(); P = dupPairs(); ML = me().admin ? mergedLately() : [];\n",
     "    C = confirmItems(); P = dupClusters(); ML = me().admin ? mergedLately() : []; dgMarkSeen(P.map(function(c){ return c.key; }));   /* patch DUPGROUP: one card per cluster; shown = seen */\n"),
    ("      '<h3 data-h=\"dups\">🔗 Possible duplicates (' + P.length + ')</h3>' + (P.map(function(x, i){\n"
     "        return '<div class=\"gcls2-row\" data-d=\"' + i + '\">Keep <b>' + esc(title(x.keep)) + '</b> <span class=\"gcls2-mut\">(' + esc(who(x.keep.rec) || '—') + ', ' + esc(ymd(x.keep.rec.createdAt || x.keep.rec.created)) + ', earliest)</span><br>and add <b>' + esc(title(x.other)) + '</b> <span class=\"gcls2-mut\">(' + esc(who(x.other.rec) || '—') + ', ' + esc(ymd(x.other.rec.createdAt || x.other.rec.created)) + ')</span> to it' +\n"
     "          '<div class=\"gcls2-mut\">' + esc(s(x.keep.rec.address)) + ' · ' + esc(s(x.other.rec.address)) + '</div><button type=\"button\" class=\"gcls2-b go\" data-a=\"merge\">Merge</button><button type=\"button\" class=\"gcls2-b\" data-a=\"notdup\">Not the same job</button></div>';\n"
     "      }).join('') || '<div class=\"gcls2-mut\">None.</div>') +\n",
     "      '<h3 data-h=\"dups\">🔗 Possible duplicates (' + P.length + ')</h3>' + dgOrphans(P) + (P.map(dgCard).join('') || '<div class=\"gcls2-mut\">None.</div>') +   /* patch DUPGROUP */\n"),
    ("    else if (row.hasAttribute('data-d')) { var y = P[+row.getAttribute('data-d')]; if (y) r = a === 'merge' ? merge(y.other.rec, y.other.kind, y.keep.rec, y.keep.kind, { how: 'same job (one tap)' }) : notDup(y.keep.kind, y.keep.rec.id, y.other.kind, y.other.rec.id); }\n",
     "    else if (row.hasAttribute('data-d')) { var y = P[+row.getAttribute('data-d')]; if (y) {   /* patch DUPGROUP: the cluster's card */\n"
     "      if (a === 'merge') {\n"
     "        var ids = Array.prototype.map.call(row.querySelectorAll('input[data-dg-i]:checked'), function(cb){ var it = y.items[+cb.getAttribute('data-dg-i')]; return it ? s(it.rec.id) : ''; }).filter(Boolean);\n"
     "        if (!ids.length) r = { ok: false, error: 'Tick at least one to merge.' };\n"
     "        else { var mr = mergeCluster(y, ids); if (mr.results) { if (mr.failed.length) DGFAIL[y.key] = (mr.merged ? mr.merged + ' merged · ' : '') + 'not merged: ' + mr.error; else delete DGFAIL[y.key]; r = { ok: true }; } else r = mr; }\n"
     "      } else if (a === 'notsame') { var it2 = y.items[+b.getAttribute('data-i')]; if (it2) r = notDup(y.keep.kind, y.keep.rec.id, it2.kind, it2.rec.id); }\n"
     "      else if (a === 'none') r = noneSame(y);\n"
     "    } }\n"),
    ("function counts(){ return { confirm: confirmItems().length, dups: dupPairs().length }; }",
     "function counts(){ var cl = dupClusters(); return { confirm: confirmItems().length, dups: cl.length, dupKeys: cl.map(function(c){ return c.key; }) }; }   /* patch DUPGROUP: clusters, not pairs */"),
    ("    var c = counts(); if (!c.confirm && !c.dups) { if (el) el.remove(); return; }\n"
     "    var txt = [c.confirm ? '🏷 ' + c.confirm + ' lead source' + (c.confirm === 1 ? '' : 's') + ' to confirm' : '', c.dups ? '🔗 ' + c.dups + ' possible duplicate' + (c.dups === 1 ? '' : 's') : ''].filter(Boolean).join(' · ');\n",
     "    var c = counts(), sn = dgSeen(), fresh = c.dupKeys.filter(function(k){ return !sn[k]; });   /* patch DUPGROUP: duplicates only when a cluster is new to this person */\n"
     "    if (fresh.length) { DGLINE = true; dgMarkSeen(fresh); }\n"
     "    var showDup = DGLINE && c.dups ? c.dups : 0;\n"
     "    if (!c.confirm && !showDup) { if (el) el.remove(); return; }\n"
     "    var txt = [c.confirm ? '🏷 ' + c.confirm + ' lead source' + (c.confirm === 1 ? '' : 's') + ' to confirm' : '', showDup ? '🔗 ' + showDup + ' possible duplicate' + (showDup === 1 ? '' : 's') : ''].filter(Boolean).join(' · ');\n"),
    ("  if (c.dups) out.push({ id: 'leadsrc2-dups', level: 'amber', key: 'leadsrc2', title: '🔗 Possible duplicates (' + c.dups + ')', text: 'The same job in the CRM twice (same house and street, same name or contact). Merge keeps the earliest.', fixes: [{ label: 'Open', run: openPanel }] });",
     "  if (c.dups) out.push({ id: 'leadsrc2-dups', level: 'amber', key: 'leadsrc2', title: '🔗 Possible duplicates (' + c.dups + ')', text: 'The same job in the CRM more than once (same house and street, same name or contact) — one card per house. Merge keeps the job, else the earliest.', items: c.dupKeys, fixes: [{ label: 'Open', run: openPanel }] });   /* patch DUPGROUP: the ✕ content is the clusters */"),
    ("  dupPairs: dupPairs, scanFresh: scanFresh,",
     "  dupPairs: dupPairs, dupClusters: dupClusters, mergeCluster: mergeCluster, noneSame: noneSame, dupSeen: dgSeen, scanFresh: scanFresh,"),
]

# ── index.html only ──
I = [
    # AUTO6: the merge archives; exact duplicates merged by themselves; Undo in 🗑 Archive
    ("W._gcOpenDataCheck = function(){\n  var it = dcItem(), refs = it && !it.done ? arr(it.refs) : [];\n",
     "W._gcOpenDataCheck = function(){\n  var it = dcItem(), refs = it && !it.done ? arr(it.refs).filter(liveRef) : [];   /* patch DUPGROUP: a pair already merged is not shown */\n"
     "  if (!CDA.ran && isAdmin()) autoMergeCustomers('the list was opened').then(function(r){ try { var o = D.querySelector('.gc-a6-ov [data-a6-dc]'); if (r && r.merged && r.merged.length && o) { o.closest('.gc-a6-ov').remove(); W._gcOpenDataCheck(); } } catch (e) {} });\n"),
    ("  if (dfb) { refs = refs.filter(function(r){ return r.kind === 'dup-customer'; }); if (!refs.length) { try { W._gcDataFull.open(); } catch (e) {} return null; } }",
     "  if (dfb) { refs = refs.filter(function(r){ return r.kind === 'dup-customer'; }); if (!refs.length && !archivedCustomers().length) { try { W._gcDataFull.open(); } catch (e) {} return null; } }   /* patch DUPGROUP: 🗑 Archive stays reachable */"),
    ("Nothing here is changed by itself — open each record and fix it; duplicates can be merged by an admin.",
     "Open each record and fix it; duplicates can be merged by an admin (the other record is archived — 🗑 Archive, ↩ Undo). Exact duplicates (the same name, phone and address) are merged by themselves.<span data-a6-dc=\"1\"></span>"),
    ("    + body + '<div style=\"display:flex;justify-content:flex-end;margin-top:12px\"><button class=\"gc-a6-btn alt\" id=\"gc-a6-x\">Close</button></div>');\n"
     "  var dfx = ov.querySelector('#gc-a6-df');",
     "    + body + archiveHtml() + '<div style=\"display:flex;justify-content:flex-end;margin-top:12px\"><button class=\"gc-a6-btn alt\" id=\"gc-a6-x\">Close</button></div>');   /* patch DUPGROUP: 🗑 Archive */\n"
     "  Array.prototype.forEach.call(ov.querySelectorAll('[data-a6-undo]'), function(b){ b.onclick = function(){ b.disabled = true; unmergeCustomer(b.getAttribute('data-a6-undo')).then(function(r){ toast(r && r.ok ? 'Merge undone — both records are back.' : (r && r.error) || 'Could not undo.'); ov.remove(); W._gcOpenDataCheck(); }); }; });\n"
     "  var dfx = ov.querySelector('#gc-a6-df');"),
    ("mergeCustomers(keep, others, list).then(function(r){ toast(r.removed ? 'Merged — ' + r.removed + ' duplicate removed'",
     "mergeCustomers(keep, others, list).then(function(r){ toast(r.removed ? 'Merged — ' + r.removed + ' duplicate archived (🗑 Archive has Undo)'"),
    ("var it = dcItem(), drefs = it && !it.done ? arr(it.refs) : [], n = drefs.length;",
     "var it = dcItem(), drefs = it && !it.done ? arr(it.refs).filter(liveRef) : [], n = drefs.length;   /* patch DUPGROUP */"),
    # the Customers page: an archived (merged) record is not a customer of its own
    ('Ot.forEach(te=>{te.name&&g.set(te.name.toLowerCase(),{...te,source:"db"})})',
     'Ot.forEach(te=>{te.name&&!(te.archived===true&&te.mergedInto)&&g.set(te.name.toLowerCase(),{...te,source:"db"})})'),
    # 👤 Customer profile: "Looks like a duplicate of" skips the archived (merged) record
    ("  return customers().filter(function(x){\n    if (!x || String(x.id) === String(c.id)) return false;",
     "  return customers().filter(function(x){\n    if (!x || String(x.id) === String(c.id) || (x.archived === true && x.mergedInto)) return false;   /* patch DUPGROUP */"),
]
START = "function mergeCustomers(keep, others, list){\n"
END = "    return { removed: removed, moved: moved };\n  });\n}\n"

t = rd(INDEX)
a = rd(TAIL)
if MARK in t and MARK in a:
    print('DUPGROUP: already patched')
    sys.exit(0)
if MARK in t or MARK in a:
    print('DUPGROUP: only one of index.html / tools/leadsrc2_tail.js carries the patch — restore both first')
    sys.exit(1)

for old, new in L:
    t = once(t, old, new, 'index.html')
    a = once(a, old, new, 'leadsrc2_tail.js')
for old, new in I:
    t = once(t, old, new, 'index.html')
if t.count(START) != 1 or t.count(END) != 1:
    print('DUPGROUP: the AUTO6 merge (mergeCustomers) not found exactly once')
    sys.exit(1)
i = t.index(START)
j = t.index(END, i) + len(END)
t = t[:i] + CUST + t[j:]

open(INDEX, 'w', encoding='utf-8').write(t)
open(TAIL, 'w', encoding='utf-8').write(a)
print('DUPGROUP: patched (index.html + tools/leadsrc2_tail.js)')
