#!/usr/bin/env python3
"""patch_VOICEDEST.py [index.html] — __GC_PATCH_VOICEDEST__ — the voice note offers a superintendent and an Assistant PM only what the server takes from them.
🎤 Voice note showed them "📣 Customer portal post" and "📢 Company announcement" too; both go to ✅ Approvals, which answers these two positions with "That is
customer portal / pricing information — it is for PMs, the office and admins." after they had talked and pressed Post. The two tiles (and the same words in the
"where" list, and what ✨ Smart route picks) go for them; the words then stay a job note. Everybody else: unchanged. By ROLE, the server's own rule
(netlify/functions/_lib/nomoney.js). Test: tools/tests/test_VOICEDEST_fn.mjs"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_VOICEDEST__' in src:
    print('already patched'); sys.exit(0)
def sub(a, b):
    global src
    assert src.count(a) == 1, (src.count(a), a[:80])
    src = src.replace(a, b)
sub("var DNAME = {}; DEST.forEach(function(d){ DNAME[d[0]] = d[1]; });\n", """var DNAME = {}; DEST.forEach(function(d){ DNAME[d[0]] = d[1]; });
/* __GC_PATCH_VOICEDEST__ — a superintendent and an Assistant PM: no customer portal post and no company announcement (the server refuses both from them) */
function vnNoAsk(){
  var r = ''; try { r = String((W._gcRP && typeof W._gcRP.role === 'function' && W._gcRP.role()) || (W._gcMeUser && (W._gcMeUser() || {}).role) || '').trim(); } catch (e) {}
  if (/admin|owner|office|book|account/i.test(r)) return false;
  try { if (W._gcIAmApm && W._gcIAmApm()) return true; } catch (e) {}
  return /(^|[^a-z])apm([^a-z]|$)|assistant\\s*(p\\.?\\s*m\\b|project\\s*manager)/i.test(r) || /^(superintendent|field supervisor)$/i.test(r) || (/super|\\bsupt\\b/i.test(r) && !/assistant|project manager/i.test(r));
}
function vnMay(k){ return !(k === 'portal' || k === 'announce') || !vnNoAsk(); }
function vnDests(){ return DEST.filter(function(d){ return vnMay(d[0]); }); }
""")
sub("if (preset && preset.dest) { sel = {}; sel[preset.dest] = true; }", "if (preset && preset.dest && vnMay(preset.dest)) { sel = {}; sel[preset.dest] = true; }")
sub("""id="_gcMicDest">' + DEST.map(function(d){""", """id="_gcMicDest">' + vnDests().map(function(d){""")
sub("dest: AI2DEST[a.type] || 'note', text: s(a.text), assignee", "dest: vnMay(AI2DEST[a.type]) && AI2DEST[a.type] || 'note', text: s(a.text), assignee")
sub("function destOpts(cur){ return DEST.concat(", "function destOpts(cur){ return vnDests().concat(")
open(path, 'w', encoding='utf-8').write(src)
print('patched')
