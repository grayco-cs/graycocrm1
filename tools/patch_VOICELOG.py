#!/usr/bin/env python3
"""patch VOICELOG (owner 12/7): 🎤 Talk my daily log.

  python3 tools/patch_VOICELOG.py [index.html]

Owner (12/7): "Talk-to-text daily log. A PM records 30 seconds in the truck. It becomes the daily log, adds the photos, and posts a
short update to the customer's portal."

What changes in index.html
  · patch AUTAI's block (<script id="gc-patch-autai">, the CRM's one 🎤): at its end, netlify/functions/_lib/voicelog.js word for word
    (window._gcVoiceLogLib — the same sorting / scrub rules the server's voice-intake.js "dailylog" action uses) and tools/voicelog_tail.js
    word for word (window._gcVoiceLog: the 🎤 Talk my daily log sheet). No new <script> block.
  · patch RP's Site Book (SB): logSet also keeps the voice log's fields (crew, materials, next steps, the photos picked, what was said,
    the customer draft, the portal post); the Daily log shows "🎤 Talk my daily log" (today) and what was said; "Approve & post" posts
    the draft the PM / crew wrote (scrubbed) with the photos picked, when there is one.
  · patch FIELDPORTAL (also tools/fieldportal.js): the job page tiles get 🎤 Talk my daily log next to 📒 Daily Log.
  · patch FIELDSIMPLE (also tools/fieldsimple.js): the PM's phone job page gets the big 🎤 Talk my daily log under its buttons;
    Home's ➕ More gets it next to 📒 Daily log.
  · the desk job page: the 🏠 Home · 🔐 Codes · 📋 Inspections bar gets the button (from the page code, the job-paint hook).
Anchors are asserted to occur exactly once; a re-run prints "already patched". Marker: /* VOICELOG */
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* VOICELOG */'

def rd(rel): return open(os.path.join(ROOT, rel), encoding='utf-8').read()

def once(t, a, b, name):
    n = t.count(a)
    assert n == 1, '%s: anchor found %d times: %r' % (name, n, a[:100])
    return t.replace(a, b)

# ── FIELDPORTAL: the job page tile ──
FP_A = "pm.photos && hasLog() && mk('log', '📒', 'Daily Log'), "
FP_B = FP_A + "pm.photos && hasLog() && W._gcVoiceLog && mk('talklog', '🎤', 'Talk my daily log') " + MARK + ", "
# ── FIELDSIMPLE: the PM's phone job page + Home's ➕ More ──
FS1_A = """'<button type="button" class="gc-fs-jmore" data-fs-j="more" aria-expanded="false">➕ More for this job</button></div>';"""
FS1_B = "(W._gcVoiceLog ? W._gcVoiceLog.btn(p) : '') + " + MARK + " " + FS1_A
FS2_A = """mbtn('data-fs-a="log"', '📒', 'Daily log') + """
FS2_B = FS2_A + """mbtn('data-vl-open=""', '🎤', 'Talk my daily log') + """ + MARK + " "

def tools_copy(rel, pairs):
    p = os.path.join(ROOT, rel); t = open(p, encoding='utf-8').read()
    if MARK in t: print(rel + ': already patched'); return
    for a, b, name in pairs: t = once(t, a, b, rel + ' ' + name)
    open(p, 'w', encoding='utf-8').write(t); print(rel + ': patched')

tools_copy('tools/fieldportal.js', [(FP_A, FP_B, 'tile')])
tools_copy('tools/fieldsimple.js', [(FS1_A, FS1_B, 'job page'), (FS2_A, FS2_B, 'home more')])

t = open(path, encoding='utf-8').read()
if MARK in t:
    print('already patched')
    sys.exit(0)

# ── RP's Site Book ──
t = once(t, "var ok = ['weather', 'work', 'deliveries', 'equipment', 'visitors', 'delays', 'safety', 'portalWanted', 'manpower'];",
  "var ok = ['weather', 'work', 'deliveries', 'equipment', 'visitors', 'delays', 'safety', 'portalWanted', 'manpower', "
  "'crew', 'materials', 'next', 'photos', 'voice', 'custDraft', 'custPhotos', 'portal', 'portalPostId', 'portalPostedAt', 'portalPostedBy', 'vlSavedAt'];   " + MARK, 'SB logSet')
t = once(t, """'<div class="sb-card wide"><h3>📝 Daily log — ' + esc(d) + '</h3><div class="gc-rp-acts"><input type="date" data-sb-logdate value="' + esc(d) + '" aria-label="Day">' +""",
  """'<div class="sb-card wide"><h3>📝 Daily log — ' + esc(d) + '</h3><div class="gc-rp-acts"><input type="date" data-sb-logdate value="' + esc(d) + '" aria-label="Day">' + (d === today() && W._gcVoiceLog ? W._gcVoiceLog.sbBtn(p) : '') + """ + "/* VOICELOG */ ", 'SB log head')
t = once(t, """'<div class="lb">Photos (' + arr(lg.photos).length + ')</div>""",
  """(W._gcVoiceLog ? W._gcVoiceLog.sbHtml(lg) : '') + """ + MARK + """ '<div class="lb">Photos (' + arr(lg.photos).length + ')</div>""", 'SB log body')
AP_A = """        var text = 'Progress on ' + lg2.date + ': ' + [s(lg2.work), s(lg2.deliveries) ? 'Deliveries: ' + s(lg2.deliveries).replace(/\\n/g, '; ') : ''].filter(Boolean).join(' ');\n"""
AP_B = AP_A + """        if (s(lg2.custDraft) && W._gcVoiceLogLib) { var vlc = W._gcVoiceLogLib.scrub(lg2.custDraft).text; if (vlc) text = vlc; }   /* VOICELOG: the draft that was written for the customer */\n"""
t = once(t, AP_A, AP_B, 'SB approve & post text')
t = once(t, """files: arr(lg2.photos).filter(function(x){ return x.ref; }).slice(0, 6).map(function(x){ return { ref: x.ref, name: x.name }; }) }""",
  """files: (arr(lg2.custPhotos).length ? arr(lg2.custPhotos) : arr(lg2.photos)).filter(function(x){ return x.ref; }).slice(0, 10).map(function(x){ return { ref: x.ref, name: x.name }; }) /* VOICELOG: the photos picked */ }""", 'SB approve & post photos')

# ── FIELDPORTAL / FIELDSIMPLE in the page (their tools copies are patched above) ──
t = once(t, FP_A, FP_B, 'FIELDPORTAL tile')
t = once(t, FS1_A, FS1_B, 'FIELDSIMPLE job page')
t = once(t, FS2_A, FS2_B, 'FIELDSIMPLE home more')

# ── the library and the page code, at the end of patch AUTAI's block (the one 🎤) ──
LIB = rd('netlify/functions/_lib/voicelog.js'); TAIL = rd('tools/voicelog_tail.js')
assert '</script' not in LIB and '</script' not in TAIL
END = "try { console.log('[GC] AUTAI: 🎤 voice notes, weekly update posts, COI / W-9 reader, receipts and payment matching — _gcAUTAI.state()'); } catch (e) {}\n})();\n\n</script>\n"
t = once(t, END, END[:-len('</script>\n')] + MARK + ' /* netlify/functions/_lib/voicelog.js, word for word */\n(function(){ var module = { exports: {} };\n' + LIB +
  '\nwindow._gcVoiceLogLib = module.exports; })();\n' + TAIL + '</script>\n', 'AUTAI end')

open(path, 'w', encoding='utf-8').write(t)
print('patched ' + path)
