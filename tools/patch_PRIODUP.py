#!/usr/bin/env python3
"""patch PRIODUP — one priority line per change; the same activity line never stored or shown twice (owner 12/8: a lead's
activity under "📝 Add a note / log a call" showed "⭐ Priority 10  12/8/2026, 1:54:00 PM · <the Owner>" 13+ times).

  python3 tools/patch_PRIODUP.py [index.html]

Why one change was listed many times: the lead's priority (patch HOT2 setPriority) logs "Priority N" from the save's mutator,
which is run on more than one copy of the lead (the overlay drawn at once, the list copy, a React updater run again, the
disk fallback, a second computer's copy) and never asked whether the value had actually changed — every copy that ran it
carried its own "Priority 10" line, each a few milliseconds apart. The r145 guard (patch ASGTEXT) and every merge of copies
(BIDMERGE core — the server's _lib/bid-merge.js and the page's copy —, the Leads "merge duplicates") matched lines on the
EXACT time string, so lines from the same second, a few ms apart, all stayed and were all shown (the panel prints the time
to the second).

This page (the server's _lib/bid-merge.js gets the same merge key, its core is copied verbatim):
  1. setPriority logs only when the value changes (the same number again → no line).
  1b. The hub's save of one lead (and patch BIDSEND's) drops that lead's exact duplicates (same type, text, second, person),
      keeping the first — not a purge of real history.
  2. One key for an activity entry: type + text + the second of its time + who (window._gcActKey). The hub's logAct never
     appends an entry whose key is already there; patch ASGTEXT's de-duplication (every write of the leads list, the 30 s
     clean pass) uses it, so exact duplicates already stored are dropped on the next save — one is kept, nothing else.
  3. Merges of lead copies (BIDMERGE core, the Leads "merge duplicates") keep one entry per key.
  4. The lead panel's activity folds identical lines (same text, second and person) into one with a small "×N" badge, so
     stored duplicates stop showing at once, with no data rewrite.
Each anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '__GC_PATCH_PRIODUP__'
if MARK in src:
    print('already patched'); sys.exit(0)

def once(old, new, label):
    global src
    n = src.count(old)
    assert n == 1, ('anchor count != 1', label, n)
    src = src.replace(old, new)

# 1. setPriority: a line only when the number changes
once("""return patchLead(id, function(l){ var was = prioOf(l); l.priority = p;""",
     """return patchLead(id, function(l){ var was = prioOf(l); if (was === p) return; /* PRIODUP: the same number again → no line */ l.priority = p;""",
     'setPriority')

# 2. the hub's logAct: one entry per (type, text, second, person)
once("""if (a.some(function(x){ return x && s(x.type) === e.type && s(x.text) === e.text && s(x.at) === e.at; })) return; a.push(e);""",
     """var K = typeof W === 'object' && W ? W._gcActKey : null, ek = K ? K(e) : ''; if (a.some(function(x){ return x && (ek ? K(x) === ek : s(x.type) === e.type && s(x.text) === e.text && s(x.at) === e.at); })) return; /* PRIODUP */ a.push(e);""",
     'hub logAct')

# 2a. the hub's save of one lead: that lead's exact duplicates (same type, text, second, person) are dropped — one is kept
CLEAN = """ if (W._gcPrioDup && Array.isArray(l.activity)) l.activity = W._gcPrioDup.uniq(l.activity); /* PRIODUP */"""
once("""var l = Object.assign({}, list[i]); if (fn2(l) === false) return null; l.updatedAt = nowIso(); list[i] = l; LEADS_NOW = list;""",
     """var l = Object.assign({}, list[i]); if (fn2(l) === false) return null; l.updatedAt = nowIso();""" + CLEAN + """ list[i] = l; LEADS_NOW = list;""",
     'hub save cleanup')
once("""var l = Object.assign({}, list[i]); if (fn2(l) === false) return null; l.updatedAt = nowIso(); list[i] = l; return list;""",
     """var l = Object.assign({}, list[i]); if (fn2(l) === false) return null; l.updatedAt = nowIso();""" + CLEAN + """ list[i] = l; return list;""",
     'bidsend save cleanup')

# 2b. ASGTEXT's de-duplication (reads and every leads-list write) uses the same key
once("""function actKey(a){ return a && typeof a === 'object' && s(a.at) ? s(a.type) + '\\u0001' + s(a.text) + '\\u0001' + s(a.at) : ''; }""",
     """function actKey(a){ if (W._gcActKey) return W._gcActKey(a); /* PRIODUP */ return a && typeof a === 'object' && s(a.at) ? s(a.type) + '\\u0001' + s(a.text) + '\\u0001' + s(a.at) : ''; }""",
     'asgtext actKey')

# 3. merges of lead copies: one entry per (second, type, text, person) — the BIDMERGE core is the server's, verbatim
OLDK = """function(a){ return s(a.at) + '|' + s(a.type) + '|' + s(a.text); }"""
NEWK = """function(a){ var t = Date.parse(s(a.at)); return (isFinite(t) ? Math.floor(t / 1000) : s(a.at)) + '|' + s(a.type) + '|' + s(a.text) + '|' + s(a.by); /* PRIODUP */ }"""
once("""k.activity = uniq([].concat.apply([], all.map(function(l){ return arr(l.activity); })), """ + OLDK,
     """k.activity = uniq([].concat.apply([], all.map(function(l){ return arr(l.activity); })), """ + NEWK,
     'bidmerge core merge')
once("""keep.activity = uniqBy([].concat.apply([], all.map(function(l){ return arr(l.activity); })), """ + OLDK,
     """keep.activity = uniqBy([].concat.apply([], all.map(function(l){ return arr(l.activity); })), """ + NEWK,
     'leads mergeInto')

# 4. the lead panel: identical lines folded, "×N"
once("""(W._gcActUniq ? W._gcActUniq(l.activity) : arr(l.activity)).forEach(function(h){ if (llHideTap(l, h)) return; tl.push(""",
     """(W._gcPrioDup ? arr(l.activity) /* PRIODUP: folded below, with ×N */ : W._gcActUniq ? W._gcActUniq(l.activity) : arr(l.activity)).forEach(function(h){ if (llHideTap(l, h)) return; tl.push(""",
     'panel activity source')
once("""  tl.sort(function(x, y){ return s(y.at).localeCompare(s(x.at)); });
  var ppl = people();""",
     """  tl.sort(function(x, y){ return s(y.at).localeCompare(s(x.at)); });
  if (W._gcPrioDup) tl = W._gcPrioDup.fold(tl);   /* PRIODUP: the same line (text, second, person) once */
  var ppl = people();""",
     'panel fold')
once("""'<li>' + (h.html || esc(h.t)) + ' <i>'""",
     """'<li>' + (h.html || esc(h.t)) + (h.n > 1 ? ' <span class="gcl-xn" data-gcl-xn="' + h.n + '" title="The same line was saved ' + h.n + ' times — shown once" style="font:700 11px Arial;color:#475569;background:#e2e8f0;border-radius:8px;padding:0 6px">×' + h.n + '</span>' : '') /* PRIODUP */ + ' <i>'""",
     'panel badge')

BLOCK = r"""<script id="gc-patch-priodup">
/* __GC_PATCH_PRIODUP__ — the same activity line is stored and shown once (owner 12/8: "⭐ Priority 10" ×13, one second).
   See tools/patch_PRIODUP.py. One key for an activity entry: type + text + the second of its time + who.
   API: window._gcActKey(entry) → key ('' without a time) · window._gcPrioDup = { key, sec, uniq(list), fold(timeline) } */
(function(W){
'use strict';
if (W.__GC_PATCH_PRIODUP__) return; W.__GC_PATCH_PRIODUP__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function sec(at){ var t = Date.parse(s(at)); return isFinite(t) ? String(Math.floor(t / 1000)) : s(at); }
function key(a){ return a && typeof a === 'object' && s(a.at) ? s(a.type) + '\u0001' + s(a.text) + '\u0001' + sec(a.at) + '\u0001' + s(a.by) : ''; }
/* the first of each key, order kept; entries without a time stay */
function uniq(list){ if (!Array.isArray(list)) return []; var seen = {}, out = []; list.forEach(function(a){ var k = key(a); if (k) { if (seen[k]) return; seen[k] = 1; } out.push(a); }); return out.length === list.length ? list : out; }
/* timeline rows { at, t | html, by } → one row per (what is shown, second, who), n = how many */
function fold(tl){
  if (!Array.isArray(tl)) return tl; var by = {}, out = [];
  tl.forEach(function(r){
    if (!r) return;
    var k = s(r.at) ? (r.html != null && r.html !== '' ? 'h' + r.html : 't' + s(r.t)) + '\u0001' + sec(r.at) + '\u0001' + s(r.by) : '';
    if (k && by[k]) { by[k].n = (by[k].n || 1) + 1; return; }
    var c = Object.assign({}, r); if (k) by[k] = c; out.push(c);
  });
  return out;
}
W._gcActKey = key;
W._gcPrioDup = { key: key, sec: sec, uniq: uniq, fold: fold };
})(window);
</script>
"""
once('<script id="gc-patch-asgtext">', BLOCK + '<script id="gc-patch-asgtext">', 'block before ASGTEXT')

open(path, 'w', encoding='utf-8').write(src)
print('patched')
