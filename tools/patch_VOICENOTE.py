#!/usr/bin/env python3
"""patch VOICENOTE (owner 12/16, iPhone): a hands-free 🎤 voice note.

"adding voice note should automatically listen to me I don't want to click the button in my phone and I should be able to post
what I said by saying post so I can do this while driving and with no hands … when I clicked speak it went through other pages first"

index.html
  · tools/voicenote_block.js in <head> (after patch SUBFILTER): window._gcVoiceNote — the 🎙 Listening… panel, "post" / "post to
    <job>" / "which job" / "cancel" / "new line", the out-loud "Posted to <job>", local restarts on a silence for ~2 minutes, and the
    🎤 Speak / 🚗 Drive mode Voice note tap taken first on the window (one step, nothing else runs on that tap).
  · patch AUTAI's openMic: every opening listens at once (not only 🎤 Speak) — in the same tap — and the keyboard is no longer
    focused instead (that focus scrolled the page under the sheet on iPhone); speechUsable() no longer says "no" in the installed
    iPhone app (the phone's speech recognition is tried there too; a refusal shows the keyboard 🎤 hint);
    window._gcAUTAI gets micRec() / micStop() for the panel.
  · patch VOICESCHED's save: a "Who" that names only a blocked / unapproved sub (window._gcSubOk.hiddenName) is not put on the
    schedule entry — a voice note never links or notifies a sub that is not approved.
Usage: python3 tools/patch_VOICENOTE.py [repo root]   (idempotent; run patch_SUBFILTER.py first)
"""
import sys, os
ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
if ROOT.endswith('index.html'):
    ROOT = os.path.dirname(ROOT) or '.'
P = os.path.join(ROOT, 'index.html')
s = open(P, encoding='utf-8').read()
if '__GC_PATCH_VOICENOTE__' in s:
    print('index.html already patched (VOICENOTE)')
    sys.exit(0)
assert '__GC_PATCH_SUBFILTER__' in s, 'run tools/patch_SUBFILTER.py first'


def rep(s, old, new):
    n = s.count(old)
    assert n == 1, (n, old[:140])
    return s.replace(old, new)


block = open(os.path.join(ROOT, 'tools/voicenote_block.js'), encoding='utf-8').read().rstrip('\n')
s = rep(s, '</script>\n<script id="gc-patch-phoneperf-early">',
        '</script>\n<script id="gc-patch-voicenote">\n' + block + '\n</script>\n<script id="gc-patch-phoneperf-early">')

# AUTAI: the phone's speech recognition is tried in the installed iPhone app too
s = rep(s, "function speechUsable(){ var C = speechCtor(); if (!C) return false; if (/iPhone|iPad|iPod/.test(navigator.userAgent) && standalone()) return false; return true; }",
        "function speechUsable(){ var C = speechCtor(); return !!C; }   /* patch VOICENOTE: tried in the installed iPhone app too (a refusal → the keyboard 🎤 hint) */")

# AUTAI: every opening listens at once, inside the tap; no keyboard focus instead
old = "  if (preset && preset.listen) { ov.__state.speak = true; ov.setAttribute('data-speak', '1'); if (speechUsable()) { try { recBtn.onclick(); } catch (e) {} } else { try { ta.focus(); } catch (e) {} } }"
assert s.count(old) == 1
new = ("  /* patch VOICENOTE: every opening listens at once (in this same tap — iOS needs it), hands-free (window._gcVoiceNote); never the keyboard\n"
       "     focus instead (on iPhone it scrolled the page under the sheet) */\n"
       "  if (!(preset && (preset.listen === false || preset.text))) { ov.__state.speak = true; ov.setAttribute('data-speak', '1'); if (speechUsable()) { try { recBtn.onclick(); } catch (e) {} try { if (W._gcVoiceNote) W._gcVoiceNote.attach(ov); } catch (e) {} } else { hint.textContent = 'Tap the 🎤 on your keyboard to talk — your phone types what you say.'; } }")
s = s.replace(old, new)

s = rep(s, "  mic: function(pid, preset){ return openMic(pid, preset); }, closeMic: closeMic,",
        "  mic: function(pid, preset){ return openMic(pid, preset); }, closeMic: closeMic, micRec: function(){ return MIC.rec; }, micStop: function(){ stopRec(); },   /* patch VOICENOTE */")

# VOICESCHED: never a hidden (blocked / unapproved) sub on the entry
s = rep(s, "    var who = vsWho(e.who), vendor = who.kind === 'staff' ? '' : who.name;",
        "    var who = vsWho(e.who), vendor = who.kind === 'staff' ? '' : who.name;\n"
        "    if (vendor && W._gcSubOk && W._gcSubOk.hiddenName(vendor)) { vendor = ''; who = { kind: '', name: '' }; }   /* patch SUBFILTER / VOICENOTE: never a blocked / unapproved sub */")
open(P, 'w', encoding='utf-8').write(s)
print('index.html patched (VOICENOTE)')
