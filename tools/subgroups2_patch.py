# patch SUBGROUPS2 — run by tools/patch_SUBGROUPS.py (stage 2). Each anchor must occur exactly once. In: src; out: OUT['src'].
M2 = '/* patch SUBGROUPS2 */'
def rep2(old, new, what):
    global src
    n = src.count(old)
    assert n == 1, (what, n)
    src = src.replace(old, new)

# 1. the CRM's group module keeps every field it does not know (rule groups, settings, fixes, archive, merges)
rep2("""function normDoc(v){
  var d = { v: 1, groups: {} };
  if (v && typeof v === 'object' && !Array.isArray(v) && v.groups && typeof v.groups === 'object') {""",
"""function normDoc(v){
  var d = { v: 1, groups: {} };
  if (v && typeof v === 'object' && !Array.isArray(v)) Object.keys(v).forEach(function(k){ if (k !== 'v' && k !== 'groups') d[k] = v[k]; });   /* patch SUBGROUPS2: the bid site's settings / fixes stay */
  if (v && typeof v === 'object' && !Array.isArray(v) && v.groups && typeof v.groups === 'object') {""", 'normDoc')
rep2("""function normG(g){ return { id: s(g.id),""", """function normG(g){ return Object.assign({}, g, { id: s(g.id),""", 'normG open')   # + every field of the group (rule, auto, autoInvite …)
rep2("""rev: s(g.rev), archived: !!g.archived, archivedAt: s(g.archivedAt) }; }
/* per group: the newer updatedAt wins""", """rev: s(g.rev), archived: !!g.archived, archivedAt: s(g.archivedAt) }); }   """ + M2 + """
/* per group: the newer updatedAt wins""", 'normG close')
rep2("""function mergeDocs(a, b){
  var out = { v: 1, groups: {} };
  [a, b].forEach(function(d){ if (!d) return; Object.keys(d.groups).forEach(function(id){""",
"""function xtra(dst, src){ Object.keys(dst).forEach(function(k){ if (k !== 'v' && k !== 'groups') delete dst[k]; }); if (src) Object.keys(src).forEach(function(k){ if (k !== 'v' && k !== 'groups') dst[k] = clone(src[k]); }); return dst; }   """ + M2 + """
function mergeDocs(a, b){
  var out = { v: 1, groups: {} };
  xtra(out, b && Object.keys(b).length > 2 ? b : a);   /* patch SUBGROUPS2: the other fields come from the later copy (the cloud's) */
  [a, b].forEach(function(d){ if (!d) return; Object.keys(d.groups).forEach(function(id){""", 'mergeDocs')
rep2("""      var doc = mergeDocs(cloud, ST.doc), prev = doc.groups[gid] ? clone(doc.groups[gid]) : null;""",
"""      var doc = xtra(mergeDocs(cloud, ST.doc), cloud), prev = doc.groups[gid] ? clone(doc.groups[gid]) : null;   /* patch SUBGROUPS2: never an older copy of the bid site's fields */""", 'save base')

# 2. 🏗 Bid portal → 👷 Subs: a link to the bid site's 👥 Sub groups
rep2("""+ '<button type="button" class="b" data-bps="refresh">↻ Refresh</button></div>'""",
"""+ '<button type="button" class="b" data-bps="refresh">↻ Refresh</button><a class="b" data-bps-groups="1" href="https://bids.grayco-cs.com/?view=subgroups" target="_blank" rel="noopener" style="text-decoration:none">👥 Sub groups</a></div>'   """ + M2, 'bp subs link')

# 3. ✅ Approvals: the card's name
rep2("""function kindLabel(k){ k = s(k); if (k === 'bp_notice') return '🏗 Bid portal e-mail';""",
"""function kindLabel(k){ k = s(k); if (k === 'sub_autoinvite') return '👥 Auto-invite subs';   """ + M2 + """ if (k === 'bp_notice') return '🏗 Bid portal e-mail';""", 'kind label')
OUT['src'] = src
