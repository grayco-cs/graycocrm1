#!/usr/bin/env python3
"""Idempotent patch FOLLOWFIX (owner's open problems, 12/04).  Usage: python3 tools/patch_FOLLOWFIX.py [index.html]

1. 📣 POST TO THE CUSTOMER (patch Q's post sheet, used by GrayCo Field, the desk Portal card and the portal editor):
   a save made on another phone / computer while the Post sheet was open on this one was undone when "Post" was tapped.
   Why: the cloud feed holds what other computers save while a sheet is open (it never redraws under a person), so this
   computer's copy of the job was the one from before the sheet opened; "Post" stamped that older copy "saved now" and it
   went up over the newer one (measured: a crew member's 40 % -> 60 % went back to 40 %).
   Now: when "Post" is tapped, the job is read from the cloud once (that one tap; no timer) and the post is added to the
   NEWEST copy anywhere (cloud, disk, screen, this computer's last save) — on the disk, on the screen and in the cloud.
   The read waits 8 s at most; with no answer the post is saved as before.

2. SCHEDULE CHANGE HISTORY (gc_sched_history, patch VOICESCHED): this page kept the newest 4 000 entries and silently
   dropped older ones from the shared list (a purge).  Rule: archive, never purge.  The server (_lib/schedsync.js
   histArchive) now moves entries older than 365 days (and any beyond the newest 3 000) to gc_sched_history_archive_YYYY.
   This page no longer drops anything: it writes the full merged list; an old entry that is in this computer's copy but
   no longer in the cloud's live list (the server archived it) is sent up once more (the server's archive keeps one copy
   per id) and then not kept on this computer, so the live list stays small and nothing is lost.
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_FOLLOWFIX__'
if MARK in src:
    print('already patched'); sys.exit(0)
assert '__GC_PATCH_Q__' in src and '__GC_PATCH_SCHEDHIST__' in src, 'FOLLOWFIX goes on top of patch Q + VOICESCHED'


def once(s, old, new):
    assert s.count(old) == 1, ('anchor count != 1', old[:90], s.count(old))
    return s.replace(old, new)


# ── 1. patch Q: saveProject(pid, change, opt) — opt.fresh: start from the newest copy anywhere, the cloud's included ──
SAVE_OLD = ("function saveProject(pid, change){\n"
            "  saving = saving.then(function(){ return doSave(pid, change); }, function(){ return doSave(pid, change); });\n"
            "  return saving;\n"
            "}\n"
            "async function doSave(pid, change){\n"
            "  var now = new Date().toISOString();\n"
            "  function put(p){ var q = Object.assign({}, p); change(q); q.updatedAt = now; q.savedAt = now; return q; }\n"
            "  var all = null; try { all = window._gcProjectsRaw ? await window._gcProjectsRaw() : await window.idbGet('projects'); } catch (e) {}\n")
SAVE_NEW = ("function saveProject(pid, change, opt){   /* " + MARK + " (FOLLOWFIX): opt.fresh — the cloud's copy of the job counts too */\n"
            "  saving = saving.then(function(){ return doSave(pid, change, opt); }, function(){ return doSave(pid, change, opt); });\n"
            "  return saving;\n"
            "}\n"
            "/* patch FOLLOWFIX: the job as the cloud has it now — read once, for a person's tap (📣 Post), never on a timer; 8 s at most */\n"
            "function cloudJob(pid){\n"
            "  if (typeof window._gcCloudGet !== 'function') return Promise.resolve(null);\n"
            "  var t = new Promise(function(res){ nST(function(){ res(null); }, 8000); });\n"
            "  var g = Promise.resolve().then(function(){ return window._gcCloudGet('projects'); }).then(function(l){\n"
            "    return Array.isArray(l) ? l.filter(function(x){ return x && String(x.id) === String(pid) && x.deleted !== true; })[0] || null : null; }, function(){ return null; });\n"
            "  return Promise.race([g, t]);\n"
            "}\n"
            "async function doSave(pid, change, opt){\n"
            "  var now = new Date().toISOString();\n"
            "  function put(p){ var q = Object.assign({}, p); change(q); q.updatedAt = now; q.savedAt = now; return q; }\n"
            "  var all = null; try { all = window._gcProjectsRaw ? await window._gcProjectsRaw() : await window.idbGet('projects'); } catch (e) {}\n"
            "  var fresh = null; if (opt && opt.fresh) { try { fresh = await cloudJob(pid); } catch (e) {} }   /* patch FOLLOWFIX */\n")
src = once(src, SAVE_OLD, SAVE_NEW)
i = src.index(SAVE_NEW)
REGION_END = src.index("async function saveDoc(id, change){", i)
region = src[i:REGION_END]


def in_region(r, old, new):
    assert r.count(old) == 1, ('region anchor count != 1', old[:90], r.count(old))
    return r.replace(old, new)


region = in_region(region, "  function newest(p){ var c = [p, recent[pid]];",
                   "  function newest(p){ var c = [p, recent[pid], fresh];   /* patch FOLLOWFIX: + the cloud's copy (opt.fresh) */")
region = in_region(region,
                   "if (p && String(p.id) === String(pid)) { var q = put(p); if (!saved) saved = q; return q; }",
                   "if (p && String(p.id) === String(pid)) { var q = put(fresh ? newest(p) : p); if (!saved) saved = q; return q; }")
region = in_region(region, "  if (!hit) { var cur = proj(pid); if (cur && !saved) saved = put(cur); }",
                   "  if (!hit) { var cur = proj(pid); if (cur && !saved) saved = put(fresh ? newest(cur) : cur); }")
src = src[:i] + region + src[REGION_END:]

POST_OLD = ("    await saveProject(pid, function(q){\n"
            "      var l = Array.isArray(q.portalPosts) ? q.portalPosts.slice() : [];\n"
            "      if (!l.some(function(x){ return x && x.id === post.id; })) l.push(post);\n"
            "      q.portalPosts = l;\n"
            "    });\n")
POST_NEW = ("    btn.textContent = 'Posting…';\n"
            "    await saveProject(pid, function(q){\n"
            "      var l = Array.isArray(q.portalPosts) ? q.portalPosts.slice() : [];\n"
            "      if (!l.some(function(x){ return x && x.id === post.id; })) l.push(post);\n"
            "      q.portalPosts = l;\n"
            "    }, { fresh: true });   /* patch FOLLOWFIX: what another computer saved while this sheet was open is kept */\n")
src = once(src, POST_OLD, POST_NEW)

# ── 2. VOICESCHED's history writer: nothing dropped (the server archives) ──
HIST_OLD = ("    var merged = order.map(function(k){ return by[k]; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }).slice(-MAXN);\n"
            "    H.list = merged; lsSet(KEY, JSON.stringify(merged)); H.pulled = Date.now();\n")
HIST_NEW = ("    /* patch FOLLOWFIX: archive, never purge — nothing is dropped here (it kept the newest MAXN and lost the rest). The\n"
            "       server (_lib/schedsync.js histArchive) moves old entries to gc_sched_history_archive_YYYY. An old entry this\n"
            "       computer still has but the cloud's live list does not (archived) goes up once more (the archive keeps one copy\n"
            "       per id) and is then not kept here. */\n"
            "    var merged = order.map(function(k){ return by[k]; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; });\n"
            "    var keepHere = merged;\n"
            "    if (remote !== null && remote.length) {\n"
            "      var inCloud = {}, oldest = ''; remote.forEach(function(m){ if (m && m.id) { inCloud[m.id] = 1; if (!oldest || s(m.at) < oldest) oldest = s(m.at); } });\n"
            "      var cut = new Date(Date.now() - 365 * 864e5).toISOString();\n"
            "      keepHere = merged.filter(function(m){ return inCloud[m.id] || (s(m.at) >= cut && s(m.at) >= oldest); });\n"
            "    }\n"
            "    H.list = keepHere; lsSet(KEY, JSON.stringify(keepHere)); H.pulled = Date.now();\n")
src = once(src, HIST_OLD, HIST_NEW)

open(path, 'w', encoding='utf-8').write(src)
print('patched FOLLOWFIX')
